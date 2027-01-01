import * as THREE from 'three'
import { smooth } from '../ease.ts'
import { travel, type Rig } from '../motion.ts'
import { GAITS, HEIGHT, POUR, POURED, RADIUS, SPRING } from '../tuning.ts'
import { mul } from '../turns.ts'
import type { Contacts } from './contacts.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Floor } from './floor.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'
import { leaveWindow, type Win } from './windows.ts'

export interface Climb {
  enterWindow: (z: Drowned) => void
  climb: (z: Drowned, dt: number) => void
}

interface ClimbNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
  floor: Floor
  contacts: Contacts
}

const V = new THREE.Vector3(),
  D = new THREE.Vector3(),
  Q = new Float32Array(4)

function keyed(u: number, col: 1 | 2 | 3, first: number) {
  const n = POUR.length,
    v = (i: number) => (i <= 0 ? first : POUR[Math.min(n - 1, i)][col])
  let i = 0
  while (i < n - 2 && u > POUR[i + 1][0]) i++
  const a = POUR[i][0],
    b = POUR[i + 1][0],
    t = (u - a) / (b - a),
    slope = (k: number) =>
      k <= 0
        ? 0
        : k >= n - 1
          ? (v(n - 1) - v(n - 2)) / (POUR[n - 1][0] - POUR[n - 2][0])
          : (v(k + 1) - v(k - 1)) / (POUR[k + 1][0] - POUR[k - 1][0]),
    t2 = t * t,
    t3 = t2 * t
  return (
    v(i) * (2 * t3 - 3 * t2 + 1) +
    slope(i) * (b - a) * (t3 - 2 * t2 + t) +
    v(i + 1) * (3 * t2 - 2 * t3) +
    slope(i + 1) * (b - a) * (t3 - t2)
  )
}

export function createClimb(ctx: SimCtx, rig: Rig, needs: ClimbNeeds): Climb {
  const { dice, voice, playback, modes, walk, floor, contacts } = needs,
    { cast, clip, play, gaitClip } = playback

  function enterWindow(z: Drowned) {
    z.from.copy(z.position)
    z.limbs.clear()
    modes.enter(z, Mode.Climb)
    z.over = false
    z.perched = !dice.chance(SPRING[z.gait])
    if (z.perched) pourOver(z)
    else springUp(z)
  }

  function springUp(z: Drowned) {
    const c = cast.climb,
      up = clip(c.up),
      a = c.from ?? 0,
      b = c.to ?? up.seconds
    z.until = (0.45 * GAITS[z.gait].climb) / z.quick
    play(z, c.up, 0.26, a, (b - a) / z.until)
  }

  function pourOver(z: Drowned) {
    z.until = GAITS[z.gait].climb / z.quick
    z.perch = z.pourY = z.wp[1]
    z.pitch = z.pourP = z.gait === 'crawl' ? 0 : POUR[0][3]
    Q[0] = Math.sin(-z.pitch / 2)
    Q[1] = Q[2] = 0
    Q[3] = Math.cos(z.pitch / 2)
    mul(Q, 0, z.shown.q, 0, z.shown.q, 0)
    play(z, dice.oneOf(cast.crawl), 0.5, ctx.random() * 2, 1.4)
    if (dice.chance(0.6)) voice.growl(z, 'chase')
  }

  const high = (z: Drowned) => {
    const s = z.win!.spot
    return s.position.y + s.sill - s.inside.y - (cast.climb.sill ?? s.sill)
  }

  function climb(z: Drowned, dt: number) {
    if (z.over) {
      if (cast.climb.over) overSill(z, dt)
      else jumpDown(z, dt)
      return
    }
    const w = z.win!,
      s = w.spot,
      u = Math.min(1, z.since / z.until),
      top = s.position.y + s.sill
    z.look = Math.min(1, z.look + dt)
    walk.turnTo(z, s.yaw, dt * 4)
    const f = (z.from.x - s.position.x) * w.ix + (z.from.z - s.position.z) * w.iz,
      x = ((z.from.x - s.position.x) * w.sx + (z.from.z - s.position.z) * w.sz) * (1 - 0.8 * smooth(u / 0.6)),
      d = z.perched ? keyed(u, 1, f) : f + (-0.04 - f) * smooth(u)
    let y = z.from.y + (top - z.from.y) * Math.sin((Math.min(1, u * 1.15) * Math.PI) / 2)
    if (z.perched) {
      z.pitch = z.pourP + (keyed(u, 3, POUR[0][3]) - z.pourP) * smooth(u / 0.13)
      z.perch = top + keyed(u, 2, z.pourY - top)
      z.look = Math.min(z.look, u < 0.4 ? 1 : 0.4)
      y = z.from.y + (s.inside.y - z.from.y) * smooth(u)
    }
    z.position.set(s.position.x + w.ix * d + w.sx * x, y, s.position.z + w.iz * d + w.sz * x)
    holdSill(z, w, u, x)
    if (u < 1) return
    if (z.perched) slideOff(z)
    else stepOver(z, d)
  }

  function holdSill(z: Drowned, w: Win, u: number, x: number) {
    const s = w.spot,
      hold = smooth(u / (z.gait === 'crawl' ? 0.04 : 0.16)) * (1 - smooth((u - (z.perched ? 0.42 : 0.6)) / 0.18))
    z.hands = hold
    z.handX = s.position.x + w.ix * 0.05 + w.sx * x
    z.handY = s.position.y + s.sill + 0.04
    z.handZ = s.position.z + w.iz * 0.05 + w.sz * x
    z.curlL = z.curlR = 0.35 + hold * 0.3
  }

  function slideOff(z: Drowned) {
    z.hands = 0
    leaveWindow(z)
    const a = z.yaw + Math.PI,
      h = contacts.next()
    h.id = z.id
    h.point.set(z.wp[0], z.wp[1], z.wp[2])
    floor.knock(z, h, V.set(Math.sin(a), -0.5, Math.cos(a)), 0.9, 0.3, dice.between(POURED))
    z.perched = false
  }

  function stepOver(z: Drowned, d: number) {
    z.over = true
    z.since = 0
    z.wind = d
    z.hands = 0
    if (!cast.climb.over) {
      play(z, gaitClip(z), 0.3)
      z.vy = 0.8
      return
    }
    const y = z.position.y,
      inside = z.win!.spot.inside.y
    play(z, cast.climb.over, 0.22, 0, 1.6 * z.quick)
    z.position.y = inside
    z.lift = high(z)
    z.fadeIn.p[1] += (y - inside - z.lift) / (rig.bodies[z.body].hip * z.size)
  }

  function jumpDown(z: Drowned, dt: number) {
    const w = z.win!,
      s = w.spot,
      v = 2.3 * dt
    z.vy -= 9.8 * dt
    z.wind += v
    z.look = Math.min(1, z.look + dt)
    if (z.wind < 0.45) {
      z.position.x += w.ix * v
      z.position.z += w.iz * v
      z.position.y = Math.max(s.position.y + s.sill, z.position.y + z.vy * dt)
      return
    }
    const m = ctx.world.move(z.position, D.set(w.ix * v, z.vy * dt, w.iz * v), RADIUS, HEIGHT)
    if (m.ground || z.position.y <= s.inside.y) {
      leaveWindow(z)
      z.over = false
      z.vy = 0
      z.dipping += 4.5
      z.going = v / dt
      modes.chase(z, true)
    }
  }

  function overSill(z: Drowned, dt: number) {
    const w = z.win!,
      s = w.spot,
      t = z.at + dt * z.rate,
      way = cast.climb.way ?? 1,
      d = z.wind + travel(z.clip, t) * way,
      x = (z.position.x - s.position.x) * w.sx + (z.position.z - s.position.z) * w.sz
    z.look = Math.min(1, z.look + dt)
    z.hands = Math.max(0, z.hands - dt * 7)
    z.curlL = z.curlR = 0.3
    z.lift = high(z) * (1 - smooth((d - z.wind - 0.2) / 0.8))
    const tx = s.position.x + w.ix * d + w.sx * x,
      tz = s.position.z + w.iz * d + w.sz * x,
      now = (z.position.x - s.position.x) * w.ix + (z.position.z - s.position.z) * w.iz
    if (now > 0.45) ctx.world.move(z.position, D.set(tx - z.position.x, -1.2 * dt, tz - z.position.z), RADIUS, HEIGHT)
    else {
      z.position.x = tx
      z.position.z = tz
    }
    if (d > 1 && w.climber === z) {
      w.climber = null
      if (z.spotIx >= 0) {
        w.front[z.spotIx] = null
        z.spotIx = -1
      }
    }
    if (t >= z.clip.seconds * (z.gait === 'walk' ? 0.97 : 0.8)) {
      leaveWindow(z)
      z.over = false
      z.lift = 0
      z.vy = 0
      z.hands = 0
      z.going = (Math.max(0, travel(z.clip, t) - travel(z.clip, z.at)) * way) / dt
      walk.settle(z)
      modes.chase(z, true)
    }
  }

  return { enterWindow, climb }
}
