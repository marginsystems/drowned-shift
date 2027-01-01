import type { Ctx } from '../../contract.ts'
import type { Moments } from '../moments.ts'

const DIE = { to: 0.3, falls: 0.6, back: 1.4 }

export interface Tempo {
  readonly over: boolean
  hitStop(seconds: number): void
  takeStop(): number
  freeze(seconds: number): void
  kill(stop: number): void
  moment(): void
  revive(): void
  end(): void
  menu(): void
  frame(dt: number, playing: boolean): number
  reset(): void
}

export function createTempo(ctx: Ctx, moments: Moments): Tempo {
  const killed = { stop: 0, at: -9 }
  let stop = 0,
    frozen = -9,
    began = -8,
    slow = 0,
    hold = 0,
    pull = 1,
    over = false,
    fell = 0

  function hitStop(seconds: number) {
    stop = Math.max(stop, seconds)
  }

  function ease(dt: number) {
    if (hold > 0) {
      hold -= dt
      pull = slow
    } else if (over && ctx.now - fell < DIE.falls) pull = Math.max(DIE.to, pull - dt * 2)
    else pull = Math.min(1, pull + dt * (over ? DIE.back : 2.2))
  }

  return {
    get over() {
      return over
    },
    hitStop,
    takeStop() {
      const s = stop
      stop = 0
      return s
    },
    freeze(seconds) {
      if (ctx.now - frozen > 0.14) {
        frozen = ctx.now
        hitStop(seconds)
      }
    },
    kill(seconds) {
      if (killed.at !== ctx.now) {
        killed.at = ctx.now
        killed.stop = 0
      }
      killed.stop = Math.max(killed.stop, seconds)
    },
    moment() {
      began = ctx.now
    },
    revive() {
      hold = 0.5
      slow = 0.35
    },
    end() {
      if (!over) fell = ctx.now
      over = true
    },
    menu() {
      over = false
    },
    frame(dt, playing) {
      if (playing) moments.frame(dt)
      let scale = 1
      if (!ctx.settings.cinematic) {
        moments.stop()
        hold = 0
        pull = 1
      } else {
        ease(dt)
        scale = Math.min(pull, moments.scale)
        if (began === killed.at && killed.stop > 0) hitStop(killed.stop)
      }
      began = -8
      return scale
    },
    reset() {
      killed.at = -9
      began = -8
      stop = slow = hold = 0
      frozen = -9
      over = false
      pull = 1
    },
  }
}
