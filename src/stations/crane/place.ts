import type * as THREE from 'three'
import type { Ctx, Spot } from '../../contract.ts'
import { balk, type Balk } from '../balk.ts'
import { jitter, Kit, noise, picture, type V3 } from '../build.ts'
import { payLamp, type PayLamp } from '../lamps.ts'
import { letters, weather } from '../letters.ts'
import type { Look, Rect } from '../materials.ts'
import { anchor, clearance, show } from '../place.ts'
import { NET } from '../salvage.ts'
import { priceTag } from './price.ts'
import { CRANE } from './way.ts'

const YELLOW = 0xc7982b,
  GREEN = 0x46534a,
  RUBBER = 0x2c2620

const CASE = 1.4,
  REACH = 5.5

const TALL = { net: 0.68 + CRANE.carry + NET.long + 0.4, hoist: 1.02 }

const STRIPS = 7

export interface Place {
  spot: Spot
  root: THREE.Group
  cover: THREE.Object3D
  rail: number
  ends: [number, number]
  strips: THREE.Object3D[]
  pays: PayLamp
  no: Balk
  tag: THREE.Object3D
  box: (c: THREE.Color) => void
}

interface Opening {
  x: number
  way: 1 | -1
  tall: number
  deep: number
  open: boolean
}

const stencil = (look: Look): Rect =>
  look.sheet.picture('salvage', 512, 128, (g, w, h) => {
    g.fillStyle = '#c7982b'
    g.fillRect(-2, -2, w + 4, h + 4)
    weather(g, w, h, 9)
    g.strokeStyle = '#17140e'
    g.lineWidth = 6
    g.strokeRect(11, 11, w - 22, h - 22)
    letters(g, 'Salvage', w / 2, h / 2 + 28, { size: 57, weight: 0.2, align: 'center', hand: 0.8 })
  })

function joist(k: Kit, rail: number, ceiling: number, ends: readonly [number, number], deep: number): void {
  const long = ends[1] - ends[0] + deep,
    mid = (ends[0] - deep + ends[1]) / 2
  for (const y of [0, 0.16]) k.box('paint', long, 0.014, 0.12, { at: [mid, rail + y, 0], color: YELLOW, shade: 0.75 })
  k.box('paint', long, 0.15, 0.01, { at: [mid, rail + 0.08, 0], color: YELLOW, shade: 0.6 })
  for (let x = ends[0] + 0.5; x < ends[1]; x += 1.6) {
    const up = Math.min(ceiling, rail + 2.4) - rail - 0.16
    if (up > 0.02) {
      k.box('steel', 0.05, up, 0.05, { at: [x, rail + 0.16 + up / 2, 0] })
      k.box('steel', 0.16, 0.02, 0.16, { at: [x, rail + 0.18, 0] })
    }
  }
}

function casing(k: Kit, pic: Rect, rail: number, { x, tall, deep, open }: Opening): void {
  const y = rail + 0.225 - tall / 2
  for (const z of [-0.47, 0.47])
    for (let i = 0; i < 4; i++)
      k.box('paint', deep / 4 - 0.004, tall, 0.02, {
        at: [x - ((i + 0.5) * deep) / 4, y, z + (i % 2) * 0.004],
        color: GREEN,
        shade: 0.75 + noise(i + z) * 0.3,
        rust: 0.3,
      })
  for (const e of [-1, 1])
    k.box('paint', deep, 0.02, 0.96, {
      at: [x - deep / 2, y + (e * tall) / 2, 0],
      color: GREEN,
      shade: 0.7,
      rust: 0.35,
    })
  if (open) k.box('paint', 0.02, tall, 0.96, { at: [x - deep, y, 0], color: GREEN, rust: 0.3 })
  for (const e of [-1, 1]) k.box('steel', deep, 0.05, 0.02, { at: [x - deep / 2, y + e * (tall / 2 - 0.05), 0.492] })
  k.box('steel', 0.76, 0.2, 0.006, { at: [x - deep / 2, rail - 0.32, 0.488], shade: 0.6 }).add(
    'sign',
    picture(0.74, 0.185, pic),
    { at: [x - deep / 2, rail - 0.32, 0.4925] },
  )
}

function frame(k: Kit, pic: Rect, rail: number, o: Opening): void {
  const { x, way, tall, deep } = o,
    y = rail + 0.225 - tall / 2
  k.box('plain', 0.05, tall - 0.07, 0.9, { at: [x + way * 0.03 - deep, y, 0], color: 0x050505 })
  if (deep > 0.1) casing(k, pic, rail, o)
  for (const z of [-0.45, 0.45])
    k.box('paint', 0.1, tall, 0.06, { at: [x + way * 0.05, y, z], color: YELLOW, shade: 0.7 })
  k.box('paint', 0.1, 0.06, 0.96, { at: [x + way * 0.05, rail + 0.24, 0], color: YELLOW, shade: 0.7 })
}

const stripAt = (x: number, way: 1 | -1, rail: number, i: number): V3 => [
  x + way * (0.08 + (i % 2) * 0.008),
  rail + 0.2,
  (i - 3) * 0.12,
]

const looseStrips = (look: Look): THREE.Object3D[] =>
  new Kit()
    .box('plain', 0.006, TALL.net - 0.09, 0.115, {
      at: [0, -(TALL.net - 0.09) / 2, 0],
      color: RUBBER,
      rough: 0.7,
    })
    .meshes(look, 'strip', STRIPS)

function stiffStrips(k: Kit, rail: number, { x, way, tall }: Opening): void {
  for (let i = 0; i < STRIPS; i++) {
    const at = stripAt(x, way, rail, i)
    k.box('plain', 0.006, tall - 0.09, 0.115, {
      at: [at[0], at[1] - (tall - 0.09) / 2, at[2]],
      rot: [0, 0, jitter(i + 1) * 0.03],
      color: RUBBER,
      rough: 0.7,
    })
  }
}

function hatchFrame(k: Kit): void {
  const { hatch } = CRANE,
    hw = hatch.w / 2 + 0.05,
    hd = hatch.d / 2 + 0.05
  for (const s of [-1, 1]) {
    k.box('paint', hw * 2 + 0.1, 0.035, 0.1, { at: [hatch.x, 0.0175, s * hd], color: YELLOW })
    k.box('paint', 0.1, 0.035, hd * 2 - 0.1, { at: [hatch.x + s * hw, 0.0175, 0], color: YELLOW })
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.bolt(hatch.x + sx * hw, 0.034, sz * hd, 0.014, { rot: [0, 0, 0] })
  for (let i = 0; i < 9; i++)
    for (const s of [-1, 1])
      k.add('paint', picture(0.07, 0.098, { u0: 0, v0: 0, u1: 0.07, v1: 0.098 }), {
        at: [hatch.x + (i - 4) * 0.155, 0.0372, s * hd],
        rot: [-Math.PI / 2, 0, 0.6],
        color: 0x15130f,
      })
}

function trestles(k: Kit, pic: Rect): void {
  const { cradle, crate } = CRANE
  for (const s of [-1, 1]) {
    const x = cradle.x + s * 0.36
    k.box('wood', 0.1, 0.07, crate.d + 0.12, { at: [x, cradle.y - 0.035, 0], plank: 4 })
    for (const z of [-1, 1]) {
      k.box('steel', 0.045, cradle.y - 0.07, 0.045, { at: [x, (cradle.y - 0.07) / 2, z * (crate.d / 2)] })
      k.box('steel', 0.13, 0.01, 0.13, { at: [x, 0.005, z * (crate.d / 2)] })
    }
    k.box('steel', 0.03, 0.04, crate.d, { at: [x, 0.13, 0] })
    k.box('steel', 0.72, 0.035, 0.03, { at: [cradle.x, cradle.y - 0.13, (s * crate.d) / 2] })
  }
  k.box('steel', 0.76, 0.2, 0.012, { at: [cradle.x, cradle.y - 0.17, crate.d / 2 + 0.035], shade: 0.6 }).add(
    'sign',
    picture(0.74, 0.185, pic),
    { at: [cradle.x, cradle.y - 0.17, crate.d / 2 + 0.0425] },
  )
}

function hatchCover(look: Look): THREE.Object3D {
  const { hatch } = CRANE,
    k = new Kit()
  k.box('steel', hatch.w + 0.02, 0.014, hatch.d + 0.02, { at: [hatch.x, 0.028, 0] })
  for (const s of [-1, 1])
    k.box('steel', hatch.w + 0.1, 0.02, 0.05, { at: [hatch.x, 0.045, s * 0.25], shade: 0.8 })
      .bolt(hatch.x + s * 0.62, 0.05, 0.25, 0.014, { rot: [0, 0, 0] })
      .bolt(hatch.x + s * 0.62, 0.05, -0.25, 0.014, { rot: [0, 0, 0] })
  return k.mesh(look, 'hatch-cover')
}

export function place(ctx: Ctx, look: Look, spot: Spot, tried: () => void): Place {
  const root = anchor(spot, `crane:${spot.id}`),
    k = new Kit(),
    ceiling = clearance(ctx.world, spot, [0, 1, 0], [0, 1, 0], 9) + 1,
    rail = Math.min(CRANE.rail, Math.max(2.95, ceiling - 0.3)),
    free = (way: 1 | -1, max: number) => clearance(ctx.world, spot, [0, rail - 0.15, 0], [way, 0, 0], max),
    ends: [number, number] = [-free(-1, REACH), free(1, REACH)],
    pic = stencil(look),
    back = free(-1, REACH + CASE),
    deep = back + ends[0],
    open = back >= REACH + CASE
  joist(k, rail, ceiling, ends, deep)

  const strips = looseStrips(look),
    left: Opening = { x: ends[0], way: 1, tall: open ? TALL.hoist : TALL.net, deep, open },
    right: Opening = { x: ends[1], way: -1, tall: TALL.hoist, deep: 0, open }
  frame(k, pic, rail, left)
  strips.forEach((strip, i) => {
    strip.position.set(...stripAt(left.x, left.way, rail, i))
    root.add(strip)
  })
  frame(k, pic, rail, right)
  stiffStrips(k, rail, right)
  hatchFrame(k)
  trestles(k, pic)
  root.add(k.mesh(look, `crane:${spot.id}`))

  const cover = hatchCover(look)
  root.add(cover)
  const tag = priceTag(look, rail)
  root.add(tag)
  show(look, root)
  return {
    spot,
    root,
    cover,
    rail,
    ends,
    strips,
    pays: payLamp(ctx, spot.id),
    no: balk(ctx, spot, tried),
    tag,
    box: look.dimmer(tag),
  }
}
