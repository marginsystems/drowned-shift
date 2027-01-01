import { B } from '../bones.ts'
import { cleaves, type Contact, type How } from '../contact.ts'
import { boneAt, part } from '../hits.ts'
import type { Rig } from '../motion.ts'
import type { LooseArms } from '../sever.ts'
import { BROKEN, DOWN, GAITS, SEVER, STAGGER } from '../tuning.ts'
import { wayOf } from './contacts.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { side, type Death } from './die.ts'
import { lose, Mode, onFeet, type Drowned } from './drowned.ts'
import type { Feigning } from './feign.ts'
import { flinch } from './flinch.ts'
import { jolt, type Floor } from './floor.ts'
import { createHarm } from './harm.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Roster } from './roster.ts'
import type { Staggering } from './stagger.ts'
import type { Voice } from './voice.ts'

interface DamageNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  floor: Floor
  feigning: Feigning
  staggering: Staggering
  death: Death
  roster: Roster
  arms: LooseArms
}

interface Struck {
  arm: number
  leg: number
  cleaver: boolean
}

interface Effect {
  amount: number
  share: number
  torn: boolean
  left: boolean
}

interface Stance {
  upright: boolean
  brace: boolean
  stepBack: boolean
}

export type Damage = (h: Contact, amount: number, o: How) => void

export function createDamage(ctx: SimCtx, rig: Rig, needs: DamageNeeds): Damage {
  const { dice, voice, playback, modes, floor, feigning, staggering, death, roster, arms } = needs,
    { enter, chase, spent } = modes,
    { growl } = voice,
    { knock } = floor,
    { between } = dice,
    harm = createHarm(rig)

  function armOf(z: Drowned, h: Contact) {
    return h.part === 'arm' ? (h.bone ?? boneAt(z, rig.bodies[z.body], h.point, 'arm')) : -1
  }

  function struck(z: Drowned, h: Contact, cleaver: boolean): Struck | null {
    const arm = armOf(z, h),
      again = cleaver && !!h.intact
    if (h.part === 'arm' && (arm < 0 || (z.gone[arm] && !again))) return null
    if (!cleaver || h.part !== 'leg') return { arm, leg: -1, cleaver }
    const leg = h.bone ?? boneAt(z, rig.bodies[z.body], h.point, 'leg')
    if (leg < B.thighL || leg > B.ballR || (z.gone[leg] && !again)) return null
    return { arm, leg, cleaver }
  }

  function bladeDamage(z: Drowned, h: Contact, amount: number) {
    if (h.part === 'head') return Math.max(amount, z.health)
    return h.part === 'leg' && z.gait !== 'crawl' ? Math.min(amount, z.full * 0.6) : amount
  }

  function damageArms(z: Drowned, bone: number, amount: number, lethal: boolean, o: How) {
    const limit = Math.min(SEVER.most, Math.max(SEVER.least, SEVER.share * z.full))
    const count = o.pellets?.length || 1
    let worst = -1
    for (let i = 0; i < count; i++) {
      const pellet = o.pellets?.[i],
        b = pellet ? armOf(z, pellet.hit) : bone
      if (b < 0 || part(b) !== 'arm' || z.gone[b]) continue
      z.hurtArm[b] += pellet ? pellet.damage : amount
      if (worst < 0 || z.hurtArm[b] > z.hurtArm[worst]) worst = b
    }
    if (lethal && bone >= 0) worst = bone
    if (worst < 0 || (z.hurtArm[worst] < limit && !(lethal && worst === bone))) return false
    return arms.release(z, worst, z.struckBy, o.push)
  }

  function comesOff(z: Drowned, h: Contact, o: How, { arm, leg, cleaver }: Struck, amount: number, lethal: boolean) {
    const limb = leg >= 0 ? leg : arm
    if (cleaver && limb >= 0) return arms.release(z, limb, z.struckBy, o.push, h.point)
    return o.by === 'gun' && (arm >= 0 || !!o.pellets?.length) && damageArms(z, arm, amount, lethal, o)
  }

  function loseFooting(z: Drowned, h: Contact, o: How) {
    z.gait = 'crawl'
    z.speed = between(GAITS.crawl.speed) * z.quick
    z.shows = BROKEN.crawl.shows
    z.pace = z.going = z.grope = z.grabs = z.hark = 0
    z.planted.fill(0)
    z.step.fill(0)
    z.soles = 0

    if (onFeet(z)) knock(z, h, o.dir, Math.min(4, o.push), 0.12, 0.3)
    else if (z.mode < Mode.Climb) playback.play(z, playback.gaitClip(z), 0.45)
    growl(z, 'hurt')
  }

  function hitLeg(z: Drowned, h: Contact, o: How, leg: number, { share, torn, left }: Effect) {
    if (leg >= 0) {
      if (torn && z.gait !== 'crawl') loseFooting(z, h, o)
      return true
    }
    const k = left ? 0 : 1
    z.hurtLeg[k] += share
    const both = o.by === 'blast' && dice.chance(DOWN.blast)
    if (z.gait === 'crawl' || !onFeet(z) || (!both && z.hurtLeg[k] <= DOWN.legs)) return false
    if (both || left) lose(z, B.calfL)
    if (both || !left) lose(z, B.calfR)
    z.gait = 'crawl'
    z.speed = between(GAITS.crawl.speed) * z.quick
    knock(z, h, o.dir, Math.min(4, o.push), 0.12, 0.3)
    growl(z, 'hurt')
    return true
  }

  function overthrown(z: Drowned, h: Contact, o: How) {
    knock(z, h, o.dir, o.push, 0.16, between(DOWN.lie))
    feigning.mayFeign(z)
    growl(z, 'hurt')
  }

  function stepBackFrom(z: Drowned, h: Contact, o: How) {
    z.impact.hit(z, h, o)
    if (z.mode === Mode.Pull && z.impact.drive < 1) {
      z.holds = false
      z.hands = 0
      enter(z, Mode.Approach)
    }
  }

  function react(z: Drowned, h: Contact, o: How, leg: number, by: Effect, stance: Stance) {
    const { amount, share, torn } = by,
      { upright, brace, stepBack } = stance
    if (z.feign) {
      z.feign = 0
      z.until = Math.min(z.until, z.since + 0.25)
      jolt(z, o, 0.5)
    }
    if (h.part === 'leg' && hitLeg(z, h, o, leg, by)) return
    const thrown = (!brace && o.push > DOWN.push) || (o.by === 'blast' && share > DOWN.share)
    if (thrown && onFeet(z) && z.gait !== 'crawl') {
      overthrown(z, h, o)
      return
    }
    if (upright && (o.by === 'gun' || o.by === 'melee')) z.limbs.hit(z, rig.bodies[z.body], h, amount, o)
    if (stepBack) stepBackFrom(z, h, o)
    const mayReel = (z.mode === Mode.Chase || z.mode === Mode.Attack || z.mode === Mode.Stare) && z.gait !== 'crawl'
    if (mayReel && (torn || staggering.reels(z, share, o.push))) staggering.reel(z, h, o, share, stepBack)
    else if (ctx.now > z.growlAt - 2) growl(z, 'hurt')
  }

  function stanceOf(z: Drowned, o: How, share: number, lethal: boolean): Stance {
    const outside = z.mode === Mode.Approach || (z.mode === Mode.Pull && !z.creep),
      upright =
        !lethal &&
        z.pinned <= ctx.now &&
        !z.fall.on &&
        z.gait !== 'crawl' &&
        (outside || (onFeet(z) && z.mode !== Mode.Up)),
      standing = upright && o.by === 'gun',
      brace = standing && o.weapon === 'pump' && share < STAGGER.share
    return { upright, brace, stepBack: standing && (outside || brace || o.push <= DOWN.push) }
  }

  return function damage(h, much, o) {
    const z = roster.find(h.id)
    if (!z?.alive) return
    const at = struck(z, h, much > 0 && cleaves(o))
    if (!at) return
    const amount = at.cleaver ? bladeDamage(z, h, much) : much
    if (z.charging && amount > 0) {
      spent(z)
      if (z.mode === Mode.Stare) chase(z)
    }
    z.face.wince()
    z.health -= amount
    const lethal = z.health <= 0,
      share = amount / z.full,
      left = h.part === 'leg' && h.bone !== undefined && o.by !== 'blast' ? h.bone < B.thighR : side(z, h.point) > 0
    z.struckBy.copy(o.dir).normalize()
    harm(z, h, o, { share, lethal, arm: at.arm })
    const stance = stanceOf(z, o, share, lethal)
    if (!z.fall.on) {
      const power = Math.min(1.7, 0.45 + share * 1.1 + o.push * 0.09),
        soft = stance.stepBack && h.part === 'torso' ? power * 0.68 : power
      flinch(z, h, stance.stepBack ? wayOf(h, o.dir) : o.dir, soft, at.arm, left)
    }
    const torn = comesOff(z, h, o, at, amount, lethal)
    ctx.bus.emit('zombie:hit', {
      id: z.id,
      part: h.part,
      damage: amount,
      point: h.point,
      dir: o.dir,
      weapon: o.weapon,
      lethal,
    })
    if (lethal) death.die(z, h, o, { torn, arm: at.arm, left })
    else react(z, h, o, at.leg, { amount, share, torn, left }, stance)
  }
}
