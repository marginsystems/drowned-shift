// Every lamp at something that is for sale says the same: it burns while the player can pay there, and only glows when not.
// So one sees across the hall, and without reading, what can be had. What it goes by is rules.asks and the scrip, nothing else.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import type { Piece } from './batch.ts'
import { clamp, Kit, lathe, mix, pipe, smooth, type Geo, type Lamp, type V3 } from './build.ts'
import { letters, measure, weather } from './letters.ts'
import { KIND, type Look, type Rect } from './materials.ts'

/** Seconds in which a filament gets hot, and in which it cools: from dark to bright and back takes more than one. rests: how long it stays off once it was switched off, so that a lamp that is only half hot cannot flicker either, whatever the scrip does. Either way it is where it should be within a second. */
export const FILAMENT = { heats: 0.35, cools: 0.9, rests: 0.25 } as const
const WHITE = new THREE.Color(1, 1, 1),
  EMBER = new THREE.Color(0.05, 0.015, 0.003)

export interface PayLamp {
  /** 0: it only glows. 1: it burns. */
  readonly level: number
  reset(): void
  step(dt: number): void
  /** What its light is multiplied by, between the last two steps. A filament with too little current is red. The same object every time. */
  light(part: number): THREE.Color
}
/** The lamp of the spot with this id. A rules that names no price leaves every lamp burning. */
export function payLamp(ctx: Ctx, id: string): PayLamp {
  let k = 1,
    was = 1,
    on = true,
    rest = 0,
    fresh = true
  const out = new THREE.Color()
  const pays = () => {
    const { rules } = ctx,
      cost = rules.asks ? rules.asks(id) : 0
    return cost >= 0 && rules.scrip >= cost
  }
  return {
    get level() {
      return k
    },
    reset() {
      fresh = true
      on = pays()
      rest = 0
      k = was = on ? 1 : 0
    },
    // A new run begins with every lamp as it should be: the first step knows better than reset, which may have been called before rules was ready.
    step(dt) {
      rest = Math.max(0, rest - dt)
      const can = pays()
      if (on && !can) {
        on = false
        rest = FILAMENT.rests
      } else if (can && (fresh || rest <= 0)) on = true
      was = k
      k = clamp(k + (on ? dt / FILAMENT.heats : -dt / FILAMENT.cools))
      if (fresh) {
        k = was = on ? 1 : 0
        fresh = false
      }
    },
    light(part) {
      return out.lerpColors(EMBER, WHITE, smooth(mix(was, k, part)))
    },
  }
}

/** A lamp over what hangs on a wall: a pipe from its rosette, an enamel shade, and a bulb that looks out below it, so that one sees from the front whether it burns. at: the middle of the bulb. up: how much higher the pipe leaves the wall. */
export function shade(look: Look, name: string, at: V3): THREE.Object3D {
  const [x, y, z] = at,
    k = new Kit(),
    rim = 0.112
  k.add(
    'steel',
    pipe(
      [
        [x, y + 0.13, 0],
        [x, y + 0.17, z * 0.3],
        [x, y + 0.185, z * 0.72],
        [x, y + 0.15, z],
        [x, y + 0.11, z],
      ],
      0.009,
      8,
    ),
    { shade: 0.7 },
  ).add(
    'steel',
    lathe(
      [
        [0, 0],
        [0.032, 0],
        [0.032, 0.008],
        [0.014, 0.016],
        [0, 0.016],
      ],
      16,
    ),
    { at: [x, y + 0.13, 0], rot: [Math.PI / 2, 0, 0], shade: 0.5 },
  )
  k.add(
    'paint',
    lathe(
      [
        [rim, 0.013],
        [rim, 0.018],
        [rim - 0.012, 0.032],
        [0.05, 0.078],
        [0.024, 0.108],
        [0, 0.118],
      ],
      24,
    ),
    { at, color: 0x35544d, rust: 0.2 },
  )
  // White enamel inside, brighter towards the bulb. It gets its light from there and from nowhere else, so it is painted as light.
  for (const [from, to, much] of [
    [[0.078, 0.046], [rim, 0.013], 0.5],
    [[0.045, 0.074], [0.078, 0.046], 1.1],
    [[0.016, 0.09], [0.045, 0.074], 1.9],
  ] as const)
    k.add('glow', lathe([from, to], 24), { at, color: new THREE.Color(1, 0.74, 0.4).multiplyScalar(much) })
  k.add(
    'brass',
    lathe(
      [
        [0, 0.044],
        [0.017, 0.044],
        [0.017, 0.078],
        [0, 0.078],
      ],
      12,
    ),
    { at, shade: 0.6 },
  ).add(
    'glow',
    lathe(
      [
        [0, -0.034],
        [0.018, -0.028],
        [0.029, -0.01],
        [0.028, 0.01],
        [0.016, 0.036],
        [0.015, 0.046],
      ],
      14,
    ),
    { at, color: new THREE.Color(5, 3.4, 1.7) },
  )
  return k.mesh(look, name)
}

/** What a pane of milk glass with a lamp behind it gives. Its power is 0: the light is in the glass and falls on nothing. */
export const BEHIND: Lamp = { at: [0, 0, 0], color: new THREE.Color(3.4, 2.4, 1.3), power: 0 }
/** A picture on milk glass, w by h metres. The bulb is behind its middle, so it is brighter there: mid is where that is on this pane, in metres. */
export function pane(
  w: number,
  h: number,
  r: Rect,
  mid: readonly [number, number] = [0, 0],
  reach = 0.36,
): Geo & { k: number[] } {
  const N = w > 0.4 ? 5 : 2,
    g: Geo & { k: number[] } = { p: [], n: [], uv: [], i: [], c: [], k: [] }
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const u = i / N,
        v = j / N,
        x = (u - 0.5) * w,
        y = (v - 0.5) * h
      g.p.push(x, y, 0)
      g.n.push(0, 0, 1)
      g.uv.push(mix(r.u0, r.u1, u), mix(r.v0, r.v1, v))
      g.k.push(KIND.pane)
      g.c!.push(1, 1, 1, mix(1, 0.34, smooth(Math.hypot(x - mid[0], y - mid[1]) / reach)))
      if (i && j) {
        const q = j * (N + 1) + i,
          d = q - N - 1
        g.i.push(d - 1, d, q, d - 1, q, q - 1)
      }
    }
  return g
}

const INK = '#1b1a17',
  PAPER = '#d9cfb4'
/** Metres. The box of light that says what something is and, much larger, what it costs. field: where the middle of the number is. */
export const BOX = { w: 0.72, h: 0.45, deep: 0.028, rim: 0.015, field: -0.07 } as const
/** Its foot is at the origin and its back at z 0. Without a cost the field stays empty, for a number that can change. */
export function priceBox(look: Look, label: string, cost?: number): Kit {
  const { w, h, deep, rim } = BOX,
    k = new Kit(),
    pic = look.sheet.picture(`box:${label}:${cost ?? ''}`, 320, 200, (g, w, h) => {
      g.fillStyle = PAPER
      g.fillRect(-2, -2, w + 4, h + 4)
      g.fillStyle = '#23393d'
      g.fillRect(-2, -2, w + 4, 63)
      weather(g, w, h, label.length + (cost ?? 0))
      g.strokeStyle = '#8f2f1f'
      g.lineWidth = 6
      g.strokeRect(9, 69, w - 18, h - 78)
      // Nobody can read squeezed letters. What does not fit loses its last word: where it leads matters more than what kind of door it is.
      let name = label
      while (name.includes(' ') && measure(name, { size: 32 }) > (w - 30) * 1.3)
        name = name.slice(0, name.lastIndexOf(' '))
      g.strokeStyle = PAPER
      letters(g, name, w / 2, 45, { size: 32, weight: 0.17, align: 'center', hand: 0.7, fit: w - 30 })
      if (cost !== undefined) {
        g.strokeStyle = INK
        letters(g, String(cost), w / 2, 166, { size: 83, weight: 0.19, align: 'center', hand: 0.8, fit: w - 56 })
      }
    })
  k.box('wood', w, h, deep - 0.008, { at: [0, h / 2, (deep - 0.008) / 2], color: 0x6d7a78 })
  for (const s of [-1, 1])
    k.box('wood', w, rim, 0.01, { at: [0, h / 2 + (s * (h - rim)) / 2, deep - 0.005], color: 0x6d7a78 }).box(
      'wood',
      rim,
      h - 2 * rim,
      0.01,
      { at: [(s * (w - rim)) / 2, h / 2, deep - 0.005], color: 0x6d7a78 },
    )
  return k.add('pane', pane(w - 2 * rim, h - 2 * rim, pic, [0, BOX.field]), { at: [0, h / 2, deep - 0.0065] })
}
/** A number on milk glass, any that has up to `many` digits. h is how high a digit's pane is. It is made of panes side by side, so it can always show what rules asks. */
export function price(look: Look, parent: THREE.Object3D, many: number, h: number, name: string) {
  const w = h * 0.62,
    gap = w * 0.96,
    faces = [...'0123456789'].map(n =>
      look.sheet.picture(`digit:${n}`, 74, 120, (g, w, h) => {
        g.fillStyle = PAPER
        g.fillRect(-2, -2, w + 4, h + 4)
        weather(g, w, h, +n * 13 + 3)
        g.strokeStyle = INK
        letters(g, n, w / 2, h - 17, { size: h - 34, weight: 0.19, align: 'center', hand: 0.8 })
      }),
    )
  const shown: { o: THREE.Object3D; piece: Piece }[] = [],
    sets = new Map<number, number>()
  // A pane for every digit in every place it can have, because the light behind them stays where it is.
  for (let n = 1; n <= many; n++) {
    sets.set(n, shown.length)
    for (let i = 0; i < n; i++) {
      const o = new THREE.Object3D(),
        x = (i - (n - 1) / 2) * gap
      o.name = name
      o.position.x = x
      o.visible = false
      parent.add(o)
      shown.push({
        o,
        piece: look.solid.add(
          o,
          ...faces.map(r => new Kit().add('pane', pane(gap, h, r, [-x, 0], 0.4)).geometry(BEHIND)),
        ),
      })
    }
  }
  let cost = -1
  return {
    get cost() {
      return cost
    },
    /** Less than 0 shows nothing. */
    set(to: number) {
      if (to === cost) return
      cost = to
      const text = to < 0 ? '' : String(Math.min(to, 10 ** many - 1)),
        first = sets.get(text.length) ?? -1
      shown.forEach(({ o, piece }, i) => {
        const at = i - first
        o.visible = first >= 0 && at >= 0 && at < text.length
        if (o.visible) look.solid.turn(piece, +text[at])
      })
    },
  }
}
