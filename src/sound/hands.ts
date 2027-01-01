import * as THREE from 'three'
import type { Ctx, Events } from '../contract.ts'
import type { FloorOf } from './cases.ts'
import { CUES } from './cues.ts'
import type { Mixer, PlayAt, Strip } from './mixer.ts'

const FALLS = 0.5,
  ASIDE = 0.45

const DOWN = new THREE.Vector3(0, -1, 0)

export class Hands {
  private flown = false
  private shut = false
  private twirl: Strip | null = null
  private from = new THREE.Vector3()
  private look = new THREE.Vector3()
  private ctx: Ctx
  private floor: FloorOf
  private there: PlayAt

  constructor(ctx: Ctx, floor: FloorOf, there: PlayAt) {
    this.ctx = ctx
    this.floor = floor
    this.there = there
  }

  stage(m: Mixer, id: string, stage: Events['weapon:reload']['stage']): void {
    if (stage === 'start') {
      this.release(m)
      this.flown = this.shut = false
    }

    if ((stage === 'out' && this.flown) || (stage === 'rack' && (this.shut || (id === 'flare' && this.proud)))) return
    m.play(`${stage}.${id}`)
  }

  handle(m: Mixer, id: string, what: Events['weapon:handle']['what']): void {
    if (what === 'drop' && id === 'pump') {
      m.play('action.pump')
      this.fall('hull')
    } else if (what === 'drop') {
      this.flown = true
      m.play(`out.${id}`)
      this.fall('magazine')
    } else if (what === 'spin' && id !== 'pump') this.twirl = m.play('spin')
    else {
      if (what === 'throw') this.shut = true
      if (CUES[`${what}.${id}`]) m.play(`${what}.${id}`)
    }
  }

  release(m: Mixer): void {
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
