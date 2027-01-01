import type { Ctx } from '../contract.ts'
import { clamp } from '../player/spring.ts'
import { heft } from './overhaul.ts'

interface Pulse {
  heavy: number
  light: number
  ms: number
}
const pulse = (heavy: number, light: number, ms: number): Pulse => ({ heavy, light, ms })

export const SHOTS: Record<string, Pulse> = {
  sidearm: pulse(0.58, 0.8, 75),
  pump: pulse(1, 0.6, 170),
  carbine: pulse(0.6, 0.8, 60),
  smg: pulse(0.14, 0.6, 36),
  lever: pulse(0.82, 0.7, 120),
  lmg: pulse(0.74, 0.45, 72),
  harpoon: pulse(0.92, 0.1, 230),
  flare: pulse(0.45, 0.25, 160),
}
export const HANDS = {
  out: pulse(0, 0.3, 24),
  in: pulse(0.2, 0.32, 30),
  ready: pulse(0.36, 0.7, 48),
  cycle: pulse(0.18, 0.42, 34),
  dry: pulse(0, 0.22, 16),
}
export const BODIES = {
  knife: pulse(0.62, 0.5, 95),
  kill: pulse(0.3, 0.8, 62),
  hurt: pulse(1, 0.35, 210),
  land: pulse(0.8, 0, 130),
}

const CUTS = {
  swing: pulse(0.05, 0.3, 40),
  cut: pulse(0.55, 0.55, 70),
  chop: pulse(1, 0.6, 150),
  runs: pulse(0.12, 0.42, 100),
  bites: pulse(0.75, 0.6, 100),
}
const TURNS = 0.1

const LAST = 1.25

const LAND = [6.4, 14] as const

const HURT = 0.45

const PATIENCE = 0.25,
  NOES = 3

export const strength = (p: Pulse): number => Math.max(p.heavy, p.light * 0.6)

interface Rumble {
  init(): void
  hand(what: 'out' | 'in' | 'ready'): void
  step(): void
  reset(): void
}

export function createRumble(ctx: Ctx): Rumble {
  const wish = { startDelay: 0, duration: 0, strongMagnitude: 0, weakMagnitude: 0 }

  let noes = { pad: 0, touch: 0 }
  let playing = false,
    over = false,
    until = -1,
    strong = 0,
    on: 'pad' | 'touch' = 'pad',
    next: Pulse | null = null,
    share = 1,
    asked = 0,
    turn = 0,
    buzz = 0,
    from = false

  const pad = () => {
    for (const p of navigator.getGamepads()) if (p?.connected && p.mapping === 'standard') return p
    return null
  }

  function play(p: Pulse, by: number) {
    const { device } = ctx.input,
      k = ctx.settings.shake * by
    let ms = p.ms
    next = null
    if (device !== on) still()
    if (device === 'mouse' || !(k > 0) || noes[device] >= NOES) return
    try {
      if (device === 'pad') {
        const motors = pad()?.vibrationActuator as GamepadHapticActuator | null | undefined
        if (!motors?.playEffect) return
        wish.duration = p.ms
        wish.strongMagnitude = Math.min(1, p.heavy * k)
        wish.weakMagnitude = Math.min(1, p.light * k)

        const mine = ++turn,
          said = noes
        motors.playEffect('dual-rumble', wish).then(
          () => {
            said.pad = 0
          },
          () => {
            said.pad++
            if (mine === turn) until = -1
          },
        )
      } else {
        if (!navigator.vibrate) return

        ms = Math.max(8, Math.round(p.ms * Math.min(1, strength(p) * k)))
        if (!navigator.vibrate(ms)) {
          noes.touch++
          return
        }
        noes.touch = 0
        turn++
      }
    } catch {
      noes[device]++
      return
    }
    on = device
    until = ctx.now + ms / 1000
    strong = strength(p) * by
  }
  function feel(p: Pulse | undefined, by = 1) {
    if (!p || !playing || over) return

    if (ctx.now >= until || strength(p) * by >= strong) play(p, by)
    else if (!next || strength(p) * by >= strength(next) * share) {
      next = p
      share = by
      asked = ctx.now
    }
  }

  function still() {
    next = null
    if (ctx.now >= until) return
    until = -1
    try {
      if (on === 'touch') navigator.vibrate?.(0)
      else (pad()?.vibrationActuator as GamepadHapticActuator | null | undefined)?.reset?.()?.catch(() => {})
    } catch {
      return
    }
  }

  return {
    init() {
      const { bus } = ctx
      bus.on('screen', e => {
        playing = e.screen === 'play'
        if (!playing) still()
      })

      bus.on('run:over', () => {
        over = true
        next = null
      })
      bus.on('weapon:fire', e => {
        const s = ctx.weapons.slots[ctx.weapons.active]
        feel(SHOTS[e.weapon], (s?.mag === 0 ? LAST : 1) * heft(s?.level))
      })
      bus.on('weapon:cycle', () => feel(HANDS.cycle))
      bus.on('weapon:dry', () => feel(HANDS.dry))
      bus.on('zombie:die', e => {
        if (e.by !== 'pickup') feel(BODIES.kill)
      })
      bus.on('melee', e => {
        if (e.hit) feel(BODIES.knife)
      })
      bus.on('weapon:swing', e => {
        from = e.heavy
        feel(CUTS.swing, e.heavy ? 1.4 : 1)
      })
      bus.on('zombie:hit', e => {
        if (e.weapon === 'machete' || e.weapon === 'cleaver') feel(from ? CUTS.chop : CUTS.cut)
      })
      bus.on('player:hurt', e => feel(BODIES.hurt, clamp(e.damage / ctx.player.maxHealth / HURT, 0.35, 1)))
      bus.on('player:land', e => {
        if (e.speed > LAND[0]) feel(BODIES.land, clamp((e.speed - LAND[0]) / (LAND[1] - LAND[0]), 0.3, 1))
      })
    },

    hand(what) {
      feel(HANDS[what])
    },
    step() {
      const g = ctx.weapons.motor
      if (g?.on && g.rev > 0.3 && ctx.now >= buzz) {
        buzz = ctx.now + TURNS
        feel(g.load > 0.5 ? CUTS.bites : CUTS.runs, g.rev)
      }
      if (next && ctx.now >= until) {
        if (ctx.now - asked > PATIENCE) next = null
        else play(next, share)
      }
    },
    reset() {
      still()
      until = -1
      buzz = 0
      from = false
      over = false
      noes = { pad: 0, touch: 0 }
    },
  }
}
