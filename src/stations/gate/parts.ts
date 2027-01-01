import type { Geo, Kit, Mat, Put, V3 } from '../build.ts'
import { DRIVE, GATE } from '../machine.ts'
import type { Look } from '../materials.ts'
import type { SolidName, Solids } from '../solids.ts'

export const LIMIT = {
  x: 1.45,
  y: GATE.run.limit + 0.078,
  z: 0.158,
  arm: 0.055,
  rest: 0.55,
  struck: 0.6,
  stud: 0.062,
  near: 0.016,
}

export const BRAKE = { x: 1.93, down: 0.085, wide: 0.05, opens: 0.018 }

export const BOX = { x: 1.86, y: 1.42 }

export const DARK = 0x39443f

export const across: V3 = [0, 0, Math.PI / 2]

export type Instead = (k: Kit, at: V3) => void

export const drive = (x: number): V3 => [x, DRIVE.y, DRIVE.z]

export const box =
  (mat: Mat, w: number, h: number, d: number, off: V3 = [0, 0, 0], o: Put = {}): Instead =>
  (k, at) => {
    k.box(mat, w, h, d, { at: [at[0] + off[0], at[1] + off[1], at[2] + off[2]], ...o })
  }

export const rod =
  (mat: Mat, r: number, l: number, off: V3 = [0, 0, 0], o: Put = {}): Instead =>
  (k, at) => {
    k.rod(mat, r, l, { at: [at[0] + off[0], at[1] + off[1], at[2] + off[2]], rot: across, seg: 20, ...o })
  }

export class Parts {
  readonly real: boolean
  private readonly solids: Solids | null
  constructor(look: Look) {
    this.solids = look.solids
    this.real = !!look.solids
  }

  one(name: SolidName): Geo | undefined {
    return this.solids?.parts.get(name)
  }

  at(name: string, instead: V3): V3 {
    return this.place(name) ?? instead
  }

  inBox(name: string, instead: V3): V3 {
    const [x, y, z] = this.place(name) ?? instead
    return [BOX.x + x, BOX.y + y, z]
  }

  put(kit: Kit, name: SolidName, at: V3, instead: Instead, o: Put = {}): Kit {
    const g = this.one(name)
    if (g) kit.add('steel', g, { ...o, at })
    else instead(kit, at)
    return kit
  }

  private place(name: string): V3 | undefined {
    return this.solids?.places[name]
  }
}
