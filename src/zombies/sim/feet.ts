import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import { limb } from '../motion.ts'
import { STRIDE } from '../tuning.ts'
import { long } from '../turns.ts'
import type { SimCtx } from './context.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Voice } from './voice.ts'

interface Foot {
  k: number
  X: number
  Z: number
  down: boolean
  still: boolean
  ox: number
  oz: number
  l: number
  up: number
}

const foot: Foot = { k: 0, X: 0, Z: 0, down: false, still: false, ox: 0, oz: 0, l: 0, up: 0 }

const plants = (z: Drowned) =>
  z.gait !== 'crawl' &&
  (z.mode === Mode.Chase ||
    z.mode === Mode.Approach ||
    z.mode === Mode.Stare ||
    z.mode === Mode.Pull ||
    z.mode === Mode.Attack ||
    z.mode === Mode.Stagger)

function plantAt(z: Drowned, k: number, x: number, w: number) {
  z.plant[k * 3] = x
  z.plant[k * 3 + 1] = w
}

function measure(z: Drowned, f: Foot) {
  f.ox = z.plant[f.k * 3] - f.X
  f.oz = z.plant[f.k * 3 + 1] - f.Z
  f.l = long(f.ox, f.oz)
  f.up = 0
  if (f.l <= 1) return
  if (z.step[f.k] > 0 && !z.snap) {
    f.ox /= f.l
    f.oz /= f.l
    f.l = 1
  } else {
    f.ox = f.oz = f.l = 0
    z.step[f.k] = 0
    plantAt(z, f.k, f.X, f.Z)
  }
}

export function createFeet(
  ctx: SimCtx,
  { point }: Voice,
): (z: Drowned, soles: number, s: number, co: number, dt: number) => void {
  function swing(z: Drowned, f: Foot, dt: number) {
    const { k } = f
    z.step[k] = Math.max(0, z.step[k] - dt / STRIDE.seconds[z.gait])
    const u = 1 - z.step[k],
      g = 1 - smooth(u)
    f.up = Math.sin(u * Math.PI) * STRIDE.high * z.size * Math.min(1, f.l * 5)
    f.ox *= g
    f.oz *= g
    if (z.step[k] !== 0) return
    plantAt(z, k, f.X, f.Z)
    z.planted[k] = f.down ? 1 : 0
    if (f.still) ctx.bus.emit('zombie:step', { id: z.id, at: point(f.X, z.position.y, f.Z), gait: 'walk' })
  }

  function stand(z: Drowned, f: Foot, dt: number) {
    const { k } = f,
      was = z.planted[k]
    if (f.l > STRIDE.most) {
      f.ox *= STRIDE.most / f.l
      f.oz *= STRIDE.most / f.l
      f.l = STRIDE.most
      plantAt(z, k, f.X + f.ox, f.Z + f.oz)
    }
    if (f.down && !(z.soles & (1 << k))) {
      f.ox *= was
      f.oz *= was
      plantAt(z, k, f.X + f.ox, f.Z + f.oz)
      z.planted[k] = 1
      if (!f.still && z.mode !== Mode.Pull)
        ctx.bus.emit('zombie:step', { id: z.id, at: point(f.X, z.position.y, f.Z), gait: z.gait })
    } else {
      z.planted[k] = f.down ? Math.min(1, was + dt * 12) : Math.max(0, was - dt * 9)
      if (z.planted[k] <= 0) {
        plantAt(z, k, f.X, f.Z)
        f.ox = f.oz = 0
      }
      if (f.down && f.l > (f.still ? STRIDE.still : STRIDE.far) * z.size && z.step[1 - k] <= 0) z.step[k] = 1
    }
    f.ox *= z.planted[k]
    f.oz *= z.planted[k]
  }

  return function feet(z, soles, s, co, dt) {
    const on = plants(z),
      wp = z.wp,
      f = foot
    for (let k = 0; k < 2; k++) {
      const b = (k ? B.footR : B.footL) * 3,
        x = wp[b],
        w = wp[b + 2]
      f.k = k
      f.X = x * co + w * s + z.position.x
      f.Z = w * co - x * s + z.position.z
      f.down = on && (soles & (1 << k)) !== 0
      f.still = z.clip.travel < 0.05
      measure(z, f)
      if (z.step[k] > 0) swing(z, f, dt)
      else stand(z, f, dt)
      if (f.up <= 0 && Math.abs(f.ox) + Math.abs(f.oz) <= 1e-4) continue
      const tx = x + f.ox * co - f.oz * s,
        tz = w + f.ox * s + f.oz * co
      limb(z.wq, wp, k ? B.thighR : B.thighL, tx, wp[b + 1] + f.up, tz, 1, 0, 0, 0.1, k ? B.ballR : B.ballL)
    }
    z.soles = soles
  }
}
