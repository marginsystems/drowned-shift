import { STEP } from '../../contract.ts'
import { B } from '../bones.ts'
import type { Held } from '../clasp.ts'
import { smooth } from '../ease.ts'
import { GAITS, GRIP, PLANKS, SILL, WINDOW } from '../tuning.ts'
import type { Attack } from './attack.ts'
import type { Climb } from './climb.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Playback } from './playback.ts'
import type { Sill } from './sill.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'
import { ground, inside, slotX, type Win, type Windows } from './windows.ts'

interface PlanksNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  walk: Walk
  windows: Windows
  attack: Attack
  climb: Climb
  sill: Sill
}

export function createPlanks(ctx: SimCtx, needs: PlanksNeeds): (z: Drowned, dt: number) => void {
  const { dice, voice, playback, walk, windows, attack, climb, sill } = needs,
    { boards } = windows

  function feel(z: Drowned, w: Win, by: number) {
    const was = z.grope
    z.grope = Math.max(0, Math.min(1, was + by))
    z.position.x += w.ix * (z.grope - was) * WINDOW.nearer
    z.position.z += w.iz * (z.grope - was) * WINDOW.nearer
  }

  function haul(z: Drowned, w: Win, dt: number) {
    if (z.gait === 'crawl') return 1
    const s = w.spot,
      y = ground(w, WINDOW.front),
      eyes = z.brow + 0.09 * z.size,
      by = s.position.y + s.sill + w.pitch * (boards(w) === 5 ? 3.55 : 3) - eyes
    z.hoist = Math.max(0, Math.min(WINDOW.hoist, z.hoist + Math.max(-0.5, Math.min(0.9, by * 4)) * dt * z.quick))
    z.position.y = y + z.hoist
    const lean =
      WINDOW.lean *
      (1 - 0.8 * smooth(by * 5)) *
      Math.min(1, z.since * 1.5 + z.hoist * 4) *
      (1 + WINDOW.further * z.grope)
    z.fling[B.spine1 * 3] += lean
    z.fling[B.spine2 * 3] += lean
    z.fling[B.spine3 * 3 + 1] += (z.mirror ? 0.5 : -0.5) * z.grope
    z.fling[B.spine2 * 3 + 2] += Math.sin(ctx.now * 1.1 + z.seed * 40) * 0.12
    return by
  }

  function within(w: Win) {
    const s = w.spot,
      p = ctx.player.position,
      deep = (p.x - s.position.x) * w.ix + (p.z - s.position.z) * w.iz,
      across = Math.abs((p.x - s.position.x) * w.sx + (p.z - s.position.z) * w.sz)
    return deep > -0.2 && deep < WINDOW.through && across < s.width / 2 + 0.7 && Math.abs(p.y - s.position.y) < 1.2
  }

  function first(z: Drowned, w: Win) {
    for (const o of w.front) if (o && o !== z && o.mode === Mode.Pull && o.id < z.id) return false
    return true
  }

  function comeIn(z: Drowned, w: Win) {
    w.climber = z
    if (!sill.creeps(z, w)) {
      climb.enterWindow(z)
      return
    }
    z.creep = STEP
    z.until = dice.between(SILL.hold)
    z.palm = inside(z, w, B.armR) > inside(z, w, B.armL)
    z.look = 1
  }

  function clawThrough(z: Drowned, w: Win, hx: number, hz: number, dt: number) {
    const s = w.spot,
      p = ctx.player.position
    if (z.pulled !== 1) {
      z.pulled = 1
      z.until = z.since + GAITS[z.gait].windup * 1.2
      z.struck = false
      voice.growl(z, 'attack')
    }
    const t = z.until - z.since,
      out =
        t > 0
          ? 0.25 + 0.2 * Math.sin(z.since * 9 + z.seed * 9)
          : 0.85 * smooth(-t / 0.12) * (1 - smooth((-t - 0.3) / 0.4)) + 0.2
    z.hands = Math.min(1, z.hands + dt * 5)
    z.handX = hx + w.ix * out + (p.x - hx) * 0.2
    z.handY = s.position.y + s.sill + 0.42 + 0.1 * Math.sin(z.since * 5)
    z.handZ = hz + w.iz * out + (p.z - hz) * 0.2
    z.curlL = z.curlR = t > 0 ? 0.25 : 0.9
    if (t < -0.12 && !z.struck) {
      z.struck = true
      attack.strike(z, WINDOW.through + 0.45)
    }
    if (t < -0.75) z.pulled = -1
  }

  function gropeIn(z: Drowned, w: Win, held: Held | null, dt: number) {
    const s = w.spot,
      out = w.deep + 0.12 + 0.34 * smooth(0.5 + 0.5 * Math.sin(z.since * 2.3 + z.seed * 30)),
      sway = 0.12 * Math.sin(z.since * 1.7 + z.seed * 11),
      most = s.width / 2 - 0.12
    if (held && Math.abs(held.on[0] - held.on[1]) === 1) z.palm = held.on[1] === 0
    else if (z.grope < 0.1) z.palm = ctx.stations?.grip ? (z.id & 1) === 1 : z.mirror
    const aside = Math.max(-most, Math.min(most, slotX(w, z.spotIx) + sway - (z.palm ? 0.3 : -0.3)))
    feel(z, w, dt * 7.5)
    z.gropeX = s.position.x + w.ix * out + w.sx * aside
    z.gropeZ = s.position.z + w.iz * out + w.sz * aside
    z.gropeY = s.position.y + s.sill + 3.1 * w.pitch + 0.07 * Math.sin(z.since * 3.1 + z.seed * 5)
    if (z.palm) z.curlR = 0.3 + 0.3 * Math.sin(z.since * 4)
    else z.curlL = 0.3 + 0.3 * Math.sin(z.since * 4)
  }

  function tear(z: Drowned, w: Win, n: number, hx: number, hz: number, low: number, dt: number) {
    const s = w.spot
    if (z.pulled !== 0) {
      z.pulled = 0
      z.since = 0
      z.until = (GAITS[z.gait].board / z.quick) * (0.85 + ctx.random() * 0.3)
    }
    const u = z.since / z.until,
      grip = smooth(u / 0.25),
      strain = u > 0.3 ? smooth((u - 0.3) / 0.5) : 0,
      jerk = strain * Math.sin(z.since * 23 + z.seed * 40) * 0.045,
      slot = PLANKS[n - 1],
      edge = s.position.y + s.sill + (slot > 3 ? slot * w.pitch - 0.09 : (slot + 1) * w.pitch + 0.065),
      at = w.deep - 0.015 - strain * 0.035 - jerk * 0.6
    const held = z.gait === 'crawl' ? null : (ctx.stations?.grip?.(z.id) ?? null)
    z.holds = held !== null
    z.hands = z.gait === 'crawl' ? 1 : grip
    z.handX = hx + w.ix * at
    z.handY = edge - strain * 0.02
    z.handZ = hz + w.iz * at
    z.curlL = z.curlR = 0.15 + grip * 0.55 + strain * 0.3
    if (n <= 4 && u < 0.8 && low < 0.12) gropeIn(z, w, held, dt)
    z.fling[B.spine2 * 3] -= strain * dt * 14
    if (u >= 1) {
      ctx.rules.breakBoard(s.id, voice.point(-w.ix, 0.25, -w.iz))
      z.pulled = -1
      z.hands = 0.5
      z.fling[B.spine1 * 3] -= 3.2
      z.fling[B.spine3 * 3 + 1] += (z.seed - 0.5) * 6
    }
  }

  return function pull(z, dt) {
    const w = z.win!,
      s = w.spot,
      n = boards(w)
    z.holds = false
    if (z.creep !== 0 && sill.creep(z, w, dt)) return
    playback.stand(z)
    walk.turnTo(z, s.yaw, dt * 3)
    z.look = Math.min(1, z.look + dt * 2)
    const low = haul(z, w, dt)
    feel(z, w, -dt * 5)
    const near = within(w),
      off = slotX(w, z.spotIx),
      hx = s.position.x + w.sx * off,
      hz = s.position.z + w.sz * off
    if (n === 0 || near) z.clasp.since = Math.max(z.clasp.since, GRIP.next)
    if (n === 0 && !w.climber && !near && first(z, w)) comeIn(z, w)
    else if (near && n < 6) clawThrough(z, w, hx, hz, dt)
    else if (n > 0) tear(z, w, n, hx, hz, low, dt)
    else if (z.gait === 'crawl') {
      z.hands = 1
      z.handX = hx
      z.handY = s.position.y + s.sill + 0.04
      z.handZ = hz
    } else z.hands = Math.max(0, z.hands - dt * 4)
  }
}
