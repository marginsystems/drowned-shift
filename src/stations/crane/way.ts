import { clamp, mix, smooth } from '../build.ts'
import { TEASE } from '../salvage.ts'

export const CRANE = {
  hatch: { x: -0.86, w: 1.3, d: 0.96 },
  cradle: { x: 0.78, y: 0.4 },
  crate: { w: 1.06, h: 0.52, d: 0.64 },
  spread: 0.74,
  hook: 0.2,
  rail: 3.35,
  under: -1.56,
  over: 0.86,
  rest: 0.95,

  dip: 0.2,

  lift: 3.2,
  roll: 3.4,
  offer: 9,
  down: 2.6,
  move: 5,

  carry: 0.25,
  haul: 0.3,
  leave: 0.55,
  enter: 0.35,

  lever: 0.35,
  fade: 0.4,
}

export interface Point {
  x: number
  y: number
}

export function crateWay(way: number): Point {
  const { hatch, cradle, under, over, dip } = CRANE,
    s = clamp((way - dip) / (1 - dip))
  return {
    x: mix(hatch.x, cradle.x, smooth(s, 0.46, 0.8)),
    y: s < 0.7 ? mix(under, over, smooth(s, 0, 0.52)) : mix(over, cradle.y, smooth(s, 0.76, 1)),
  }
}

export function hookWay(way: number, high: number): number {
  const { crate, spread, under, dip } = CRANE,
    grip = crate.h + spread + 0.04
  return way < dip ? mix(high, under + grip, smooth(way, 0.04, dip)) : crateWay(way).y + grip
}

export const flap = (way: number): number => 1.72 * smooth(way, 0, CRANE.dip * 0.5)

export function knock(since: number, long: number): number {
  let x = 0
  for (const k of TEASE.knocks) {
    const t = since - k * long
    if (t > 0 && t < 0.4) x += Math.exp(-t * 13) * Math.sin(t * 52)
  }
  return x
}

export const towards = (x: number, goal: number, most: number): number =>
  x < goal ? Math.min(goal, x + most) : Math.max(goal, x - most)

export const railX = (drive: number, end: number): number =>
  drive <= 0 ? CRANE.hatch.x : mix(CRANE.hatch.x, end - 0.7, drive ** 1.5)
