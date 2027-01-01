import { smooth } from '../build.ts'
import { TEASE } from '../salvage.ts'
import { GLOW, type Pull } from './pull.ts'
import { crateWay, CRANE, towards } from './way.ts'

function tint(p: Pull): (typeof GLOW)[keyof typeof GLOW] {
  const { rests, last } = p.tick
  if (!rests || p.now.open < 0.45) return GLOW.shut
  if (p.bad) return GLOW.bad
  return last && p.worth ? GLOW[p.worth] : GLOW.shut
}

function wish(p: Pull, ending: number): number {
  const { rests, teased, last, passed } = p.tick
  if (!rests) return 0
  if (teased) return CRANE.lever * smooth(passed, 0, TEASE.over)
  if (p.bad) return 0.9
  if (last && p.worth === 'great') return 1.3 * ending
  return last && p.worth === 'poor' ? 0.4 * ending : 0.8 * ending
}

export function glows(p: Pull, dt: number): void {
  const { now, tick, stage, worth, tone } = p
  if (now.glow > 0) tone.lerp(tint(p), 1 - Math.exp(-4.5 * dt))
  else tone.copy(GLOW.shut)

  const ending = stage === 'offer' ? 1 - 0.75 * smooth(p.since, p.long * 0.6, p.long) : 1
  now.glow = now.lamp > 0 ? 0 : towards(now.glow, wish(p, ending), dt / CRANE.fade)
  now.lamp = towards(now.lamp, now.glow > 0 || (tick.up && now.way > 0.84) ? 0 : 1, dt / CRANE.fade)
  now.shaft = towards(
    now.shaft,
    tick.last && worth !== 'poor' ? (worth === 'great' ? 1 : 0.22) * ending : 0,
    dt / CRANE.fade / 1.5,
  )
  now.swell = towards(
    now.swell,
    stage === 'lift' && now.way > 0.05 && crateWay(now.way).y + CRANE.crate.h < 0 ? 1 : 0,
    dt / CRANE.fade,
  )
  now.steady = towards(now.steady, stage === 'idle' ? 0 : 1, dt / 0.6)
}
