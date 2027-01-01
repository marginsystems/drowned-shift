import { clamp } from '../../player/spring.ts'

type Room = (s: number) => number

export function until(room: Room, s: number, to: number, speed: number): number {
  let g = room(s)
  while (s < to) {
    const n = Math.min(to, s + clamp(g / speed, 1 / 90, 1 / 20)),
      h = room(n)
    if (h >= 0) {
      s = n
      g = h
      continue
    }
    let a = s,
      b = n
    for (let i = 0; i < 9; i++) {
      const m = (a + b) / 2
      if (room(m) >= 0) a = m
      else b = m
    }
    room(b)
    return a
  }
  return NaN
}

export function back(room: Room, s: number, to: number): number {
  let a = s
  while (a > to) {
    const n = Math.max(to, a - 1 / 60)
    if (room(n) < 0) {
      a = n
      continue
    }
    let b = n
    for (let i = 0; i < 9; i++) {
      const m = (a + b) / 2
      if (room(m) < 0) a = m
      else b = m
    }
    room(a)
    return b
  }
  return NaN
}
