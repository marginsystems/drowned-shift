import * as THREE from 'three'
import type { DoorSpot } from '../../contract.ts'
import { clamp, smooth } from '../build.ts'
import type { Gate } from '../gate.ts'
import { GATE, lifted, when } from '../machine.ts'

export const DOORS = { shutter: 1.98, gate: when('stop'), freezer: 1.79, net: 1.4, head: 2, look: 1 }

export type DoorKind = 'shutter' | 'gate' | 'freezer' | 'net'

export const LEFT = 0.06

const spring = (t: number, wide: number, fast: number) =>
  t > 0 && t < 1 ? wide * Math.abs(Math.sin(t * fast)) * Math.exp(-t * 5) : 0
export const travel: Record<DoorKind, (t: number) => number> = {
  shutter: t => {
    const u = clamp((t - 0.3) / (DOORS.shutter - 0.3))
    return (
      u * u * (1.7 - 0.7 * u) +
      (t < 0.4 ? 0.006 * Math.sin(t * 75) ** 2 * smooth(t, 0, 0.04) * (1 - smooth(t, 0.2, 0.4)) : 0) -
      spring(t - DOORS.shutter, 0.018, 16)
    )
  },

  gate: t => lifted(t) / (GATE.opening.h - LEFT),

  freezer: t => {
    const u = clamp((t - 0.45) / (DOORS.freezer - 0.45))
    return u * u * (1.45 - 0.45 * u) * 1.012 - (t > DOORS.freezer ? 0.012 * smooth(t - DOORS.freezer, 0, 0.16) : 0)
  },

  net: t => {
    const u = clamp((t - 0.08) / (DOORS.net - 0.16)) * 6,
      i = Math.floor(u)
    return Math.min(1, (i + smooth((u - i) / 0.75)) / 6) * 1.018 - 0.018 * smooth(t, DOORS.net - 0.06, DOORS.net + 0.04)
  },
}

export const LAP = 0.12,
  PAST = 0.02

export const freeAt = (kind: DoorKind, k: number, size: Size): boolean =>
  kind === 'freezer'
    ? k >= (size.w + LAP) / (size.w + LAP + PAST)
    : k * (size.h - LEFT) >= Math.min(DOORS.head, size.h - LEFT)

export const kindOf = (d: DoorSpot): DoorKind => {
  const s = `${d.id} ${d.label}`.toLowerCase()
  return /shutter/.test(s) ? 'shutter' : /freez|cold/.test(s) ? 'freezer' : /\bnet\b/.test(s) ? 'net' : 'shutter'
}

export function gap(kind: DoorKind, k: number, size: Size, side = 1, out = new THREE.Vector4()): THREE.Vector4 {
  const { w, h } = size
  if (kind !== 'freezer') return out.set(-w / 2, w / 2, 0, Math.max(0, k * (h - LEFT)))
  const free = clamp(k * (w + LAP + PAST) - LAP, 0, w)
  return side > 0 ? out.set(-w / 2, -w / 2 + free, 0, h) : out.set(w / 2 - free, w / 2, 0, h)
}

export const shine = (t: number): number => smooth(t, 0.4, 1.35) * (1 - smooth(t, 2, 3.5))

export const CLEAR = 4.4

export const PACE: Record<DoorKind, number> = { shutter: 1, gate: 0.68, freezer: 1, net: 1 }

export interface Size {
  w: number
  h: number
}

interface Landing {
  t: number
  x: number
  z: number
}

export interface Leaf {
  kind: DoorKind
  group: THREE.Object3D
  side?: number
  lands?: readonly Landing[]
  machine?: Gate
  set(k: number, t: number): void
}
