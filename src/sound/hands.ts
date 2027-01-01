// What the hands do with the gun: the stages of a reload, and what happens between them. Weapons says when, see weapon:handle in the contract.
import * as THREE from 'three'
import type { Ctx, Events, Surface } from '../contract.ts'
import { CUES } from './cues.ts'
import type { Mixer, Place, Strip } from './mixer.ts'

/** Seconds that a magazine or hull falls from the gun to the floor, about 1.2 m, and how far to the left of the player it comes down, in metres. */
export const FALLS = 0.5,
  ASIDE = 0.45
const DOWN = new THREE.Vector3(0, -1, 0)

export class Hands {
  /** Since this reload began: the magazine has flown already, and the gun was thrown shut already. */
  private flown = false
  private shut = false
  private twirl: Strip | null = null
  private from = new THREE.Vector3()
  private look = new THREE.Vector3()
  private ctx: Ctx
  private floor: (surface: Surface | undefined, at: THREE.Vector3) => string
  private there: (name: string, at: Place, more?: number, rate?: number, delay?: number) => Strip | null
  constructor(
    ctx: Ctx,
    floor: (surface: Surface | undefined, at: THREE.Vector3) => string,
    there: (name: string, at: Place, more?: number, rate?: number, delay?: number) => Strip | null,
  ) {
    this.ctx = ctx
    this.floor = floor
    this.there = there
  }

  stage(m: Mixer, id: string, stage: Events['weapon:reload']['stage']) {
    if (stage === 'start') {
      this.release(m)
      this.flown = this.shut = false
    }
    // The magazine was heard when it left, and the gun when it snapped shut. An overhauled flare gun is thrown shut after this, and is heard then.
    if ((stage === 'out' && this.flown) || (stage === 'rack' && (this.shut || (id === 'flare' && this.proud)))) return
    m.play(`${stage}.${id}`)
  }
  handle(m: Mixer, id: string, what: Events['weapon:handle']['what']) {
    // The extractor trips before the hand reaches the cartridge pocket.
    if (what === 'drop' && id === 'pump') {
      m.play('action.pump')
      this.fall('hull')
    } else if (what === 'drop') {
      this.flown = true
      m.play(`out.${id}`)
      this.fall('magazine')
    }
    // A single wrist flick on Gullscare. Only the pistol's flourish lasts until interrupted.
    else if (what === 'spin' && id !== 'pump') this.twirl = m.play('spin')
    else {
      if (what === 'throw') this.shut = true
      if (CUES[`${what}.${id}`]) m.play(`${what}.${id}`)
    }
  }
  /** A shot, another gun or the next reload ends the turn around the finger. */
  release(m: Mixer) {
    if (this.twirl?.name === 'spin') m.stop(this.twirl, 0.05)
    this.twirl = null
  }
  private get proud() {
    const { slots, active } = this.ctx.weapons
    return (slots?.[active]?.level ?? 0) > 0
  }
  private fall(kind: 'magazine' | 'hull') {
    const { from, look } = this,
      p = this.ctx.player.position
    if (!this.ctx.player.look?.(look)) look.set(0, 0, -1)
    look.y = 0
    const l = look.length() || 1
    from.set(p.x + (look.z / l) * ASIDE + (look.x / l) * 0.3, p.y + 1, p.z - (look.x / l) * ASIDE + (look.z / l) * 0.3)
    const h = this.ctx.world.ray(from, DOWN, 6)
    from.y = h ? h.point.y : p.y
    this.there(`${kind}.${this.floor(h?.surface, from)}`, from, 0, 1, FALLS)
  }
}
