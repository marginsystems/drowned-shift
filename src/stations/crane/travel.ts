import { clamp, jitter, smooth } from '../build.ts'
import { TEASE } from '../salvage.ts'
import type { Pull } from './pull.ts'
import { crateWay, CRANE, hookWay, railX, towards } from './way.ts'

export function lends(p: Pull, dim: number, dt: number): void {
  const { now } = p
  now.lent = towards(now.lent, now.way === 0 && !p.next && p.stage !== 'lift' ? dim : 0, dt / 0.3)
}

export function rises(p: Pull, dt: number): void {
  const { now, stage, long, tick } = p
  tick.up = stage === 'lift' || stage === 'roll' || stage === 'offer'
  tick.passed = stage === 'roll' ? clamp(p.since / long) : 0

  if (tick.up) now.way = Math.min(1, now.way + dt / (stage === 'lift' ? Math.max(0.8, long * 0.94) : 0.5))
  else if (now.open < 0.02) {
    const wait = p.bad && stage === 'sunk' && p.since < long + 0.5 ? CRANE.dip : 0,
      pace =
        p.netted && now.way <= CRANE.dip
          ? CRANE.dip / Math.max(0.5, long * CRANE.haul)
          : 1 / (stage === 'move' ? 1.2 : Math.max(0.8, long * 0.9))
    now.way = Math.max(Math.min(now.way, wait), now.way - dt * pace)
  }

  tick.rests = now.way === 1 && (stage === 'roll' || stage === 'offer')
  tick.teased = stage === 'roll' && tick.passed < TEASE.over
  now.open = tick.rests
    ? tick.teased
      ? Math.max(now.open, Math.min(CRANE.lever, now.open + dt / 1.1))
      : Math.min(1, now.open + dt / 0.75)
    : Math.max(0, now.open - dt / 0.4)
}

export function drives(p: Pull, dt: number): void {
  const { now, was, speed } = p
  if (!p.next || now.way !== 0) return
  const pace = dt / Math.max(0.5, Math.max(p.long, 2) * (p.handed ? CRANE.enter : CRANE.leave))
  if (!p.handed) {
    now.drive = Math.min(1, now.drive + pace)
    if (now.drive < 1) return
    p.settle(p.next)
    p.handed = true
    was.drive = 1
    p.netted = false
    now.push = was.push = speed.push = 0
  } else {
    now.drive = Math.max(0, now.drive - pace)
    if (now.drive > 0) return
    p.next = null
    p.handed = false
    if (p.stage === 'move') p.stage = 'idle'
  }
}

export function swings(p: Pull, time: number, dt: number): number {
  const { now, was, speed, here } = p,
    end = here.ends[0],
    x = now.way > 0 ? crateWay(now.way).x : railX(now.drive, end),
    along = (x - (now.way > 0 ? crateWay(was.way).x : railX(was.drive, end))) / dt,
    shove = clamp((along - speed.along) / dt, -9, 9),
    long = Math.max(0.5, here.rail - 0.7 - hookWay(now.way, CRANE.rest) - CRANE.hook),
    calm = Math.max(smooth(now.way, 0.93, 1), now.way > 0 ? 1 - smooth(crateWay(now.way).y, 0.1, 0.8) : 0)
  speed.along = along

  speed.turn += (-(9.8 / long) * now.swing - (shove / long) * 0.2 - speed.turn * (0.7 + calm * 14)) * dt
  now.swing = clamp((now.swing + speed.turn * dt) * (1 - calm * 0.2), -0.2, 0.2)
  speed.tilt +=
    (-(9.8 / long) * now.tilt +
      jitter(time * 7) * (now.way > 0 && now.way < 0.95 ? 0.5 : 0.06) -
      speed.tilt * (0.6 + calm * 14)) *
    dt
  now.tilt = clamp((now.tilt + speed.tilt * dt) * (1 - calm * 0.2), -0.12, 0.12)

  const near = clamp(1 - Math.abs(x - end) / 0.75)
  speed.push += ((near * (p.handed ? 0.9 : -1) - now.push) * 90 - speed.push * 7) * dt
  now.push += speed.push * dt
  return x
}
