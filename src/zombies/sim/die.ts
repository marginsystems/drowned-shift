import type * as THREE from 'three'
import { STEP, type ZombieHit } from '../../contract.ts'
import { B } from '../bones.ts'
import { cleaves, type How } from '../contact.ts'
import { choose, start as startDeath, Way, type Case } from '../death.ts'
import type { LooseHeads } from '../head.ts'
import { luck } from '../scare.ts'
import type { LooseArms } from '../sever.ts'
import { DEAD, DEATH, DOWN, WOUND } from '../tuning.ts'
import { long } from '../turns.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { lose, Mode, onFeet, type Drowned } from './drowned.ts'
import { jolt, type Floor } from './floor.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Roster } from './roster.ts'
import { leaveWindow } from './windows.ts'

export interface Lost {
  torn: boolean
  arm: number
  left: boolean
}

export interface Death {
  die: (z: Drowned, h: ZombieHit, o: How, lost: Lost) => void
  dying: (z: Drowned) => void
  reset: () => void
}

interface DeathNeeds {
  dice: Dice
  playback: Playback
  modes: Modes
  floor: Floor
  roster: Roster
  arms: LooseArms
  heads: LooseHeads
}

interface Blow {
  on: number
  aside: number
  x: number
  z: number
}

export function side(z: Drowned, p: THREE.Vector3): number {
  const a = z.yaw + Math.PI
  return (p.x - z.position.x) * Math.cos(a) - (p.z - z.position.z) * Math.sin(a)
}

function turnOf(z: Drowned, h: ZombieHit, d: THREE.Vector3) {
  return (h.point.z - z.wp[2]) * d.x - (h.point.x - z.wp[0]) * d.z > 0 ? 1 : -1
}

export function createDeath(ctx: SimCtx, needs: DeathNeeds): Death {
  const { dice, playback, modes, floor, roster, arms, heads } = needs,
    { cast, play } = playback,
    { chance, oneOf } = dice,
    ways = new Uint8Array(2),
    CASE: Case = { part: 'chest', going: 0, behind: false, last: false }

  const loseForearm = (z: Drowned, left: boolean, o: How) =>
    arms.release(z, left ? B.foreL : B.foreR, z.struckBy, o.push)

  function cutOff(z: Drowned, h: ZombieHit, o: How, { arm, left }: Lost) {
    if (cleaves(o)) {
      if (h.part === 'head') heads.release(z, h.point, z.struckBy, o.push)
      return false
    }
    if (!o.severs || h.part === 'head' || (h.part === 'torso' && luck(z, 6151) >= 0.3)) return false
    if (h.part === 'leg') lose(z, left ? B.calfL : B.calfR)
    else if (arm >= 0) arms.release(z, arm, z.struckBy, o.push)
    else loseForearm(z, side(z, h.point) > 0, o)
    return true
  }

  function blownApart(z: Drowned, h: ZombieHit, o: How) {
    const gibbed = o.by === 'blast' ? o.push > 5 : h.part === 'head' && (o.push > 5 || !!o.severs)
    if (!gibbed) return false
    if (h.part === 'head' || chance(0.35)) lose(z, B.head)
    if (o.by === 'blast') {
      if (chance(0.5)) lose(z, chance(0.5) ? B.calfL : B.calfR)
      if (chance(0.5)) loseForearm(z, chance(0.5), o)
    }
    return true
  }

  const wholeShell = (z: Drowned, h: ZombieHit, o: How) =>
    o.by === 'gun' && h.part === 'torso' && (o.also?.length ?? 0) >= WOUND.whole && luck(z, 4177) < WOUND.arm

  function chooseWay(z: Drowned, h: ZombieHit, legs: boolean, thrown: boolean, blow: Blow, throwOfDice: number) {
    CASE.part = h.part === 'torso' ? (h.point.y < (z.wp[1] + z.wp[B.spine3 * 3 + 1]) / 2 ? 'belly' : 'chest') : h.part
    CASE.going = z.going
    CASE.behind = blow.on > 0.6
    CASE.last = roster.alive === 0
    const way = thrown ? Way.Thrown : legs ? choose(CASE, throwOfDice, ways) : Way.Weight
    if (legs) {
      ways[1] = ways[0]
      ways[0] = way
    }
    return way
  }

  function lastClip(h: ZombieHit, way: Way, { on, aside }: Blow) {
    const d = cast.death
    if (way >= Way.Stumble && way <= Way.Fold) return oneOf(h.part === 'head' ? cast.flinch.head : cast.flinch.body)
    if (h.part === 'head' && on < -0.5 && chance(0.6)) return oneOf(d.head)
    if (on > 0.6) return oneOf(d.forward)
    if (on < -0.6) return oneOf(d.backward)
    return oneOf(aside > 0 ? d.left : d.right)
  }

  function limpAfter(o: How, way: Way, walks: boolean, gibbed: boolean, throwOfDice: number, more: number) {
    if (!walks) return 0.1
    if (gibbed) return 0.14
    if (way !== Way.Weight && way !== Way.Thrown) return DEATH.limp[way]
    if (way === Way.Weight && throwOfDice < 0.25) return 0.22
    return Math.max(0.18, 1.15 - o.push * 0.13) * (0.75 + more * 0.5)
  }

  function die(z: Drowned, h: ZombieHit, o: How, lost: Lost) {
    const was = z.mode,
      a = z.yaw + Math.PI,
      l = long(o.dir.x, o.dir.z) || 1,
      blow: Blow = {
        on: (o.dir.x * Math.sin(a) + o.dir.z * Math.cos(a)) / l,
        aside: (o.dir.x * Math.cos(a) - o.dir.z * Math.sin(a)) / l,
        x: o.dir.x / l,
        z: o.dir.z / l,
      },
      steady = onFeet(z) || was === Mode.Pull || was === Mode.Approach,
      walks = steady && z.gait !== 'crawl'
    leaveWindow(z)
    z.perched = false
    z.health = 0
    roster.died()
    z.deadAt = ctx.now

    const off = cutOff(z, h, o, lost),
      gibbed = blownApart(z, h, o)
    let { torn } = lost
    if (!torn && wholeShell(z, h, o)) torn = loseForearm(z, side(z, h.point) > 0, o)

    const legs = walks && !z.fall.on && z.lost === 0 && z.pinned <= ctx.now && !z.gone[B.calfL] && !z.gone[B.calfR],
      hard = gibbed || o.by === 'blast' || o.push > DOWN.push,
      thrown = hard && z.pinned <= ctx.now && (legs || o.by === 'blast'),
      throwOfDice = ctx.random(),
      hand = ctx.random() < 0.5 ? -1 : 1,
      more = ctx.random(),
      way = chooseWay(z, h, legs, thrown, blow, throwOfDice)
    if (z.fall.on) jolt(z, o, 0.5)
    else {
      if (walks) play(z, lastClip(h, way, blow), 0.12, 0, 1.15)
      floor.throwDown(z, h, o.dir, Math.min(9, 0.3 + o.push), limpAfter(o, way, walks, gibbed, throwOfDice, more))
      const turn = way === Way.Spin && Math.abs(blow.on) > 0.3 ? turnOf(z, h, o.dir) : hand
      startDeath(z.fall, way, Math.sin(a), Math.cos(a), blow.x, blow.z, turn, more, z.position.y, STEP)
    }
    modes.enter(z, Mode.Dying)
    z.lift = 0
    z.over = false
    ctx.bus.emit('zombie:die', {
      id: z.id,
      part: h.part,
      point: h.point,
      dir: o.dir,
      weapon: o.weapon,
      by: o.by,
      gibbed: gibbed || torn || off,
    })
  }

  function dying(z: Drowned) {
    z.look = 0
    z.hands = 0
    z.curlL = z.curlR = 0.35
    if (z.pinned > ctx.now) {
      z.since = Math.min(z.since, DEAD.lie * 0.6)
      z.fall.asleep = false
    }
    if (z.since > DEAD.lie) z.fade = Math.min(1, (z.since - DEAD.lie) / DEAD.fade)
    if (z.fade >= 1) roster.free(z)
  }

  return {
    die,
    dying,
    reset() {
      ways[0] = ways[1] = 0
    },
  }
}
