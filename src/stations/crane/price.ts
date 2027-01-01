import * as THREE from 'three'
import type { Balk } from '../balk.ts'
import { BEHIND, BOX, price, priceBox } from '../lamps.ts'
import type { Look } from '../materials.ts'

const PRICE = { x: 1.76, y: 2.3 } as const

const DIGITS = PRICE.y + BOX.h / 2 + BOX.field,
  SWAY = 0.05

interface Digits {
  ask(cost: number): void
  light(c: THREE.Color): void
  sway(rail: number, no: Balk, part: number): void
}

function sways(o: THREE.Object3D, y: number, rail: number, no: Balk, part: number): void {
  const a = no.sway(part) * SWAY
  o.rotation.z = a
  o.position.x = PRICE.x + (rail - y) * Math.sin(a)
}

export const boxSways = (box: THREE.Object3D, rail: number, no: Balk, part: number): void => {
  sways(box, PRICE.y, rail, no, part)
}

export function priceTag(look: Look, rail: number): THREE.Object3D {
  const tag = priceBox(look, 'Salvage')
  for (const s of [-1, 1])
    tag
      .rod('steel', 0.006, rail - PRICE.y - BOX.h, { at: [s * (BOX.w / 2 - 0.06), (rail - PRICE.y + BOX.h) / 2, 0.01] })
      .box('steel', 0.03, 0.05, 0.012, { at: [s * (BOX.w / 2 - 0.06), BOX.h + 0.01, 0.01], shade: 0.8 })
      .box('steel', 0.05, 0.02, 0.14, { at: [s * (BOX.w / 2 - 0.06), rail - PRICE.y - 0.012, 0], shade: 0.8 })
  const box = tag.mesh(look, 'crane-price', BEHIND)
  box.position.set(PRICE.x, PRICE.y, -0.01)
  return box
}

export function createDigits(look: Look, root: THREE.Object3D): Digits {
  const digits = new THREE.Group(),
    asked = price(look, digits, 4, 0.25, 'crane-digit'),
    light = look.dimmer(digits)
  digits.position.set(PRICE.x, DIGITS, -0.01 + BOX.deep - 0.0058)
  root.add(digits)
  return {
    ask(cost) {
      asked.set(cost)
    },
    light,
    sway(rail, no, part) {
      sways(digits, DIGITS, rail, no, part)
    },
  }
}
