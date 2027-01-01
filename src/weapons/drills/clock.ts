import { ROLL, SAME, TIP, key, low, type Frame, type Now, type Own } from '../moves.ts'
import { through, type Key, type Mark } from '../reach.ts'

export const clock = (n: Now): number =>
  n.stage === 'none'
    ? -1
    : n.stage === 'out' || n.stage === 'open'
      ? n.part
      : n.stage === 'in' || n.stage === 'each'
        ? 1 + n.part
        : n.stage === 'rack' || n.stage === 'close'
          ? 2 + n.part
          : (n.empty ? 3 : 2) + n.part

const AT = [0, 0, 0, 0, 0, 0]

export function lay(f: Frame, marks: readonly Mark[], t: number, own: Own = SAME): void {
  const [x, y, z, rx, ry, rz] = through(marks, t, AT, f.hip) as [number, number, number, number, number, number],
    g = f.gun,
    more = 1 + TIP * own.tip
  g.x += x
  g.y += y
  g.z += z
  g.rx += rx * more
  g.ry += ry * more
  g.rz += rz * more + ROLL * own.roll * Math.min(1, Math.abs(rz) * 2)
}

export function part(f: Frame, name: string, marks: readonly Mark[], t: number): void {
  through(marks, t, AT)
  f.part(name, AT[0], AT[1], AT[2], AT[3], AT[4], AT[5])
}

export function touch(f: Frame, t: number, at: number, long: number, by: readonly number[]): void {
  const s = (t - at) * long
  if (s <= 0 || s > 0.5) return
  const k = Math.sin(s * 21) * Math.exp(-s * 9) * 1.75,
    g = f.gun
  g.x += by[0] * k
  g.y += by[1] * k
  g.z += by[2] * k
  g.rx += by[3] * k
  g.ry += by[4] * k
  g.rz += by[5] * k
}

interface Jam {
  gunJam: readonly Mark[]
  right: readonly Key[]
  rack: readonly [number, number][]
}

export function rackBolt(n: Now, f: Frame, { gunJam, right, rack }: Jam, by: readonly number[]): void {
  const t = n.part + (n.stage === 'back' ? 1 : 0)
  if (n.calm) low(n, f)
  else lay(f, gunJam, t, n.own)
  f.arms?.hand('right', right, key(t, ...rack))
  touch(f, t, 1, 0.3, by)
}

export function moved(t: number, [, ...way]: Mark): Mark {
  return [t, ...way]
}

export const later = (keys: readonly Key[], by: number): Key[] => keys.map(k => ({ ...k, t: k.t + by }))

export const PALM: readonly Key[] = [
  { t: 0, take: 'foot', way: 'blow' },
  { t: 0.05, take: 'foot' },
]
