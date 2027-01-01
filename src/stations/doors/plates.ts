import type * as THREE from 'three'
import type { DoorSpot } from '../../contract.ts'
import { pipe } from '../build.ts'
import { BEHIND, BOX, priceBox } from '../lamps.ts'
import type { Look } from '../materials.ts'
import type { DoorKind } from './travel.ts'

export const PLATE = { w: BOX.w, h: BOX.h, y: 1.24, lies: 1 }

export const STRIKES = Math.sqrt(PLATE.y / 4.9)

const WIRE = BOX.h + 0.17

const FACE = { shutter: [0.075, 0.008], gate: [0.1, 0.033], freezer: [0.198, 0.034], net: [0.18, 0.06] } as const

interface Lying {
  y: number
  lean: number
}

function fallen(s: number): Lying {
  const down = STRIKES,
    f = Math.max(0, Math.min(1, (s - down) / (PLATE.lies - down)))
  return { y: Math.max(0, PLATE.y - 4.9 * Math.min(s, down) ** 2), lean: (f * f * Math.PI) / 2 }
}

export interface Plates {
  glow: (c: THREE.Color) => void
  fall(s: number): void
  swing(a: number): void
}

export function createPlates(look: Look, root: THREE.Group, spot: DoorSpot, kind: DoorKind, z: number): Plates {
  const board = priceBox(look, spot.label, spot.cost),
    { w: pw, h: ph } = PLATE
  for (const x of [-1, 1])
    board
      .add(
        'steel',
        pipe(
          [
            [x * (pw / 2 - 0.05), ph - 0.008, 0.031],
            [x * (pw / 2 - 0.05), ph + 0.01, 0.022],
            [0, ph + 0.17, 0.004],
          ],
          0.003,
          3,
          6,
        ),
        {},
      )
      .bolt(x * (pw / 2 - 0.05), ph - 0.0075, 0.0275, 0.005)
  const plates = [1, -1].map(side => {
    const o = board.mesh(look, 'door-plate', BEHIND)
    o.position.z = z + FACE[kind][side > 0 ? 0 : 1]
    o.rotation.set(0, side > 0 ? 0 : Math.PI, 0)
    root.add(o)
    return o
  })
  let swung = 0
  return {
    glow: look.dimmer(...plates),
    fall(s) {
      const { y, lean } = fallen(s)
      for (const o of plates) {
        o.position.y = y + 0.004 + 0.028 * Math.sin(lean)
        o.rotation.x = o.rotation.y ? -lean : lean
      }
    },
    swing(a) {
      if (a === swung) return
      swung = a
      for (const o of plates) {
        const r = o.rotation.y ? -a : a
        o.rotation.z = r
        o.position.x = WIRE * Math.sin(a)
      }
    },
  }
}
