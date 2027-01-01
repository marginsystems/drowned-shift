// The staff canteen lockers. One of each row still has a key in it, and behind it is a tin.
import * as THREE from 'three'
import { STEP, type Ctx, type PerkId, type World } from '../contract.ts'
import { balk, type Balk } from './balk.ts'
import type { Piece } from './batch.ts'
import {
  clamp,
  jitter,
  Kit,
  lathe,
  mix,
  noise,
  picture,
  pipe,
  sheetMetal,
  smooth,
  type Dent,
  type Lamp,
} from './build.ts'
import { gear, ROW, sign } from './gear.ts'
import { payLamp, type PayLamp } from './lamps.ts'
import { letters, weather } from './letters.ts'
import type { Look, Rect } from './materials.ts'
import { createMeal, EAT, glows, type Meal } from './meal.ts'
import { anchor, clearance, show, wallAt, type Station } from './place.ts'
import { emblem, shut, TINS } from './tins.ts'
export { EAT } from './meal.ts'

type PerkSpot = World['perks'][number]
interface Locker {
  spot: PerkSpot
  cards: Piece[]
  cost: number
  perk: PerkId
  root: THREE.Group
  door: THREE.Object3D
  key: THREE.Object3D
  tin: THREE.Object3D
  inside: Piece
  stripes: Piece | null
  pool: Piece | null
  open: number
  was: number
  owned: boolean
  since: number
  light: number
  pays: PayLamp
  no: Balk
  /** How each card hangs. */ hung: number[]
  glow: (c: THREE.Color) => void
  key0: number
  key1: number
}
export interface Lockers extends Station {
  open(p: PerkId): boolean
  readonly eating: boolean
  readonly meal: Meal
}
/** Metres: one locker of a row is so wide and so deep, and its foot is so high above the floor. */
export const BOX = { w: 0.36, d: 0.46, foot: 0.12 } as const
/** Metres: a number card is so wide and so high, hangs so far from the next one, and its digit is so high: 13 pixels from 1.9 m away in a window of 480 lines. Five of them fill the door up to the key, so they are narrow. rail is where they hang, in the space of the door, lap how far every second one hangs in front of its neighbours. */
export const CARD = {
  w: 0.0505,
  h: 0.112,
  step: 0.052,
  digit: 0.083,
  rail: [BOX.w / 2 - 0.03, 0.934, 0.0225],
  lap: 0.002,
} as const
/** The light behind a door has so many strengths, from shut to open. */
const LIGHTS = 16
/** What is left of the light in a locker while one cannot pay. */
const TUBE = 0.02
/** What a locker does for somebody who cannot pay: the key turns by so much of its way, the door jerks and the cards swing, in radians. */
const GIVES = { key: 0.35, door: 0.05, cards: 0.22 } as const
/** And while one can. An open door shows the whole of the light, so there it needs less. */
const ASKING = 1.9

export function createLockers(ctx: Ctx, look: Look): Lockers {
  const lockers: Locker[] = [],
    { w: W, d: D, foot: base } = BOX,
    H = ROW.ironbelly[1]
  const faces = [...'0123456789 '].map(n => card(look, n)),
    light = lightPictures(look)
  for (const spot of ctx.world.perks) {
    const root = anchor(spot, `tin:${spot.id}`),
      z = Math.max(wallAt(ctx.world, spot, 0, 1), wallAt(ctx.world, spot, 0.5, 1)),
      body = new Kit(),
      t = TINS[spot.perk],
      grey = [0x6d8f88, 0x5f857e, 0x79928a],
      glow = new THREE.Color(t.glow),
      k = spot.perk.length
    const front = z + D
    for (let i = -1; i <= 1; i++) {
      const x = i * W,
        c = grey[i + 1],
        h = ROW[spot.perk][i + 1]
      if (!h) continue
      for (const s of [-1, 1])
        body.box('paint', 0.012, h, D - 0.02, {
          at: [x + s * (W / 2 - 0.006), base + h / 2, z + D / 2 - 0.01],
          color: c,
          shade: 0.8,
        })
      body
        .box('paint', W, h, 0.01, { at: [x, base + h / 2, z + 0.006], color: c, shade: i ? 0.8 : 0.5 })
        .box('paint', W, 0.012, D - 0.02, { at: [x, base + 0.006, z + D / 2 - 0.01], color: c, shade: 0.6 })
      body.box('paint', W, 0.016, D, { at: [x, base + h, z + D / 2], color: c })
      if (!i)
        body.box('paint', W - 0.02, 0.01, D - 0.04, { at: [x, base + 1.32, z + D / 2 - 0.02], color: c, shade: 0.7 })
      if (i) lockerDoor(body, x, base, front, W, h, c, k + i, false)
      // A lid that stands over a little, and four feet.
      body.box('paint', W + (i ? 0.03 : 0.012), 0.022, D + 0.03, {
        at: [x + i * 0.008, base + h + 0.018, z + D / 2 + 0.008],
        color: 0x6f8580,
      })
      for (const s of i ? [i] : ROW[spot.perk][0] && ROW[spot.perk][2] ? [] : [1])
        for (const f of [0.05, D - 0.05])
          body.box('steel', 0.04, base, 0.04, { at: [x + s * (W / 2 - 0.05), base / 2, z + f], shade: 0.7 })
    }
    root.add(body.mesh(look, 'lockers'))
    // What stands on it is lit from below by the tube on top, in the colour of the tin.
    root.add(
      gear(spot.perk, W, base, z, front, look.shapes).mesh(look, 'locker-gear', {
        at: [0, base + (spot.perk === 'quickhands' ? 1.3 : H) + 0.02, front + 0.42],
        color: glow.clone().lerp(new THREE.Color(0xffffff), 0.35),
        power: 0.8,
      }),
    )
    // The inside of the middle one, pale and lit by its own lamp, so that the light comes out through the louvres. It grows stronger when the door opens.
    const pale = 0xcfd8d2,
      inside = new THREE.Object3D()
    inside.name = 'locker-light'
    root.add(inside)
    const shine = (n: number) => {
      const k = new Kit(),
        much = 1 + 1.5 * smooth(n / (LIGHTS - 1)),
        lamp: Lamp = { at: [0, base + H - 0.09, front - 0.12], color: t.glow, power: 0.75 * much }
      k.box('glow', W - 0.06, 0.008, 0.02, {
        at: [0, base + H - 0.03, front - 0.09],
        color: glow.clone().multiplyScalar(4 * much),
      })
      k.box('paint', W - 0.03, H - 0.03, 0.004, { at: [0, base + H / 2, z + 0.016], color: pale })
        .box('paint', W - 0.03, 0.006, D - 0.05, { at: [0, base + 1.329, z + D / 2 - 0.02], color: pale })
        .box('paint', W - 0.03, 0.006, D - 0.05, { at: [0, base + 0.016, z + D / 2 - 0.02], color: pale })
      for (const s of [-1, 1])
        k.box('paint', 0.004, H - 0.03, D - 0.04, {
          at: [s * (W / 2 - 0.016), base + H / 2, z + D / 2 - 0.02],
          color: pale,
        })
      return k.box('steel', 0.012, 0.02, 0.012, { at: [0, base + 1.24, z + 0.03] }).geometry(lamp)
    }
    const leaf = new Kit()
    lockerDoor(leaf, W / 2, 0, 0, W, H, grey[1], k, true)
    const pic = look.sheet.picture(`locker:${spot.perk}`, 256, 192, (g, w, h) => {
      g.scale(w / 300, h / 300)
      signPicture(g, 300, 300, spot.perk)
    })
    leaf
      .add('sign', sign(spot.perk, pic), { at: [W / 2, 1.145, 0.021] })
      .rod('bright', 0.0025, 0.264, { at: [CARD.rail[0], CARD.rail[1], 0.022], rot: [0, 0, Math.PI / 2], seg: 6 })
    for (const s of [-1, 1]) leaf.bolt(W / 2 + s * 0.05, spot.perk === 'secondwind' ? 1.255 : 1.04, 0.0235, 0.004)
    const door = leaf.mesh(look, 'locker-door', {
      at: [W / 2, 1.5, 0.34],
      color: new THREE.Color(t.glow).lerp(new THREE.Color(0xffffff), 0.45),
      power: 0.2,
    })
    door.position.set(-W / 2, base, front)
    root.add(door)
    const kk = new Kit()
    kk.rod('brass', 0.0035, 0.05, { rot: [Math.PI / 2, 0, 0] }).add(
      'brass',
      lathe(
        [
          [0.011, -0.0025],
          [0.02, -0.0025],
          [0.02, 0.0025],
          [0.011, 0.0025],
          [0.011, -0.0025],
        ],
        16,
      ),
      { at: [0, 0, 0.042], rot: [0, 0, Math.PI / 2] },
    )
    kk.add(
      'steel',
      pipe(
        [
          [0, 0, 0.056],
          [0, -0.03, 0.06],
          [0, -0.05, 0.058],
        ],
        0.0015,
        5,
      ),
    ).add(
      'plain',
      lathe(
        [
          [0, -0.0012],
          [0.019, -0.0012],
          [0.019, 0.0012],
          [0, 0.0012],
        ],
        16,
      ),
      { at: [0, -0.066, 0.058], rot: [Math.PI / 2, 0, 0], color: t.color, rough: 0.5 },
    )
    const key = kk.mesh(look, 'locker-key')
    key.position.set(W - 0.055, 0.93, 0.022)
    door.add(key)
    // The price hangs under it: five number cards on a rail, each with ten faces and an empty one.
    const cards = Array.from({ length: 5 }, (_, i) => {
      const o = new THREE.Object3D()
      o.name = 'locker-card'
      o.position.set(CARD.rail[0] + (i - 2) * CARD.step, CARD.rail[1], CARD.rail[2] + (i % 2) * CARD.lap)
      o.rotation.z = jitter(k * 5 + i) * 0.045
      door.add(o)
      return look.solid.add(o, ...faces)
    })
    const floor = spill(look, spot, front, t.glow, ctx.world, root, light)
    const can = shut(look, spot.perk).mesh(look, 'tin', { at: [0, 0.32, 0.14], color: t.glow, power: 0.35 })
    can.scale.setScalar(1.35)
    can.position.set(0, base + 1.333, z + D * 0.62)
    can.rotation.y = 0.25
    root.add(can)
    show(look, root)
    lockers.push({
      spot,
      cards,
      cost: 0,
      perk: spot.perk,
      root,
      door,
      key,
      tin: can,
      inside: look.solid.add(inside, ...Array.from({ length: LIGHTS }, (_, n) => shine(n))),
      ...floor,
      open: 0,
      was: 0,
      owned: false,
      since: -1,
      light: 0,
      pays: payLamp(ctx, spot.id),
      no: balk(ctx, spot),
      hung: cards.map(c => c.o.rotation.z),
      glow: look.dimmer(root),
      key0: 0,
      key1: 0,
    })
  }
  const tube = new THREE.Color(),
    at = new THREE.Vector3(),
    clear = (x: number, y: number) => {
      for (const l of lockers) {
        l.root.worldToLocal(at.set(x, l.spot.position.y, y))
        if (Math.abs(at.x) < W * 1.5 + 0.12 && Math.abs(at.z) < 0.42) return false
      }
      return true
    }
  const meal = createMeal(ctx, look, [...new Set(lockers.map(l => l.perk))], light.puff, clear)
  ctx.bus.on('perk', e => {
    const l = e.owned && lockers.find(l => l.perk === e.perk)
    if (l) meal.start(e.perk, l.tin)
  })
  ctx.bus.on('player:down', e => {
    if (!e.revives) meal.stop()
  })
  return {
    open: p => lockers.some(l => l.perk === p && l.open > 0.5),
    get eating() {
      return meal.eating
    },
    meal,
    reset() {
      meal.reset()
      for (const l of lockers) {
        l.owned = ctx.rules.perks.has(l.perk)
        l.open = l.was = l.light = l.key0 = l.key1 = l.owned ? 1 : 0
        l.since = l.owned ? 9 : -1
        price(l, -1)
        price(l, asked(l))
        l.pays.reset()
        l.no.reset()
        put(l, l.open, 1, ctx.now)
      }
    },
    step(dt) {
      const { prompt, progress } = ctx.rules
      for (const l of lockers) {
        price(l, asked(l))
        l.pays.step(dt)
        l.no.step(dt)
        const own = ctx.rules.perks.has(l.perk)
        if (own !== l.owned) {
          l.owned = own
          l.since = own ? 0 : -1
        }
        if (l.since >= 0) l.since += dt
        l.was = l.open
        l.open = own ? Math.max(l.open, smooth(l.since, 0, EAT.door)) : Math.max(0, l.open - dt * 1.6)
        l.light = own ? Math.max(l.light, smooth(l.since, 0, EAT.light)) : Math.max(0, l.light - dt * 1.6)
        // The key goes round while use is held, so that the door can spring open in the very step in which it is paid for.
        l.key0 = l.key1
        const to = own ? 1 : prompt?.kind === 'perk' && prompt.id === l.spot.id ? smooth(progress, 0.15, 0.95) : 0
        l.key1 = to > l.key1 ? to : Math.max(to, l.key1 - dt * 5)
      }
      meal.step(dt)
    },
    frame(t) {
      const part = clamp(1 - (ctx.now - t) * 60)
      for (const l of lockers) put(l, mix(l.was, l.open, part), part, t)
      meal.frame(t)
    },
  }
  /** What rules asks for this tin now, or -1 while nobody says: then the hooks are empty. */
  function asked(l: Locker): number {
    const { rules } = ctx,
      p = rules.prompt
    return rules.priceOf?.(l.perk) ?? (p?.kind === 'perk' && p.id === l.spot.id ? p.cost : -1)
  }
  function price(l: Locker, cost: number) {
    if (l.cost === cost) return
    l.cost = cost
    const digits = (cost < 0 ? '' : String(Math.min(cost, 99999))).padStart(5)
    l.cards.forEach((c, i) => look.solid.turn(c, digits[i] === ' ' ? 10 : +digits[i]))
  }
  function put(l: Locker, k: number, part: number, t: number) {
    const turn = mix(l.key0, l.key1, part),
      s = l.since - (1 - part) * STEP - EAT.door,
      no = l.owned ? 0 : l.no.give(t),
      sway = l.owned ? 0 : l.no.sway(part) * GIVES.cards
    // It springs open, goes too far and swings back a little.
    l.key.rotation.z = (-Math.min(1, turn + no * GIVES.key) * Math.PI) / 2
    for (let i = 0; i < l.cards.length; i++) l.cards[i].o.rotation.z = l.hung[i] + sway * (1 - 0.13 * i)
    l.door.rotation.y =
      -k * 1.95 - no * GIVES.door - (l.owned && s > 0 && s < 2 ? 0.2 * Math.exp(-s * 4.5) * Math.sin(s * 15) : 0)
    l.tin.visible = !(l.owned && l.since > 0.03)
    // Shut, it says whether one can pay. Open, its light is what one has paid for. A tube with too little current is dim and keeps its colour.
    const shut = l.pays.light(part),
      much = mix(mix(TUBE, ASKING, shut.g), 1, l.light)
    l.glow(tube.setScalar(much))
    const n = Math.round(l.light * (LIGHTS - 1))
    look.solid.turn(l.inside, n)
    if (l.stripes) look.decal.turn(l.stripes, n)
    if (l.pool) look.decal.turn(l.pool, n)
  }
}
/** What is painted on a sign: the colour and the drawing of its tin and the name, laid out for its shape. */
function signPicture(g: CanvasRenderingContext2D, w: number, h: number, id: PerkId) {
  const t = TINS[id],
    c = w / 2,
    name = (text: string, y: number, size: number, fit: number, x = c) =>
      letters(g, text, x, y, { size, weight: 0.21, align: 'center', fit })
  g.fillStyle = t.color
  g.fillRect(-2, -2, w + 4, h + 4)
  g.strokeStyle = g.fillStyle = t.ink
  g.lineCap = g.lineJoin = 'round'
  g.lineWidth = 5
  const draw = (x: number, y: number, s: number) => {
    g.save()
    g.translate(x, y)
    g.scale(s, s)
    emblem(g, id, 0, 0)
    g.restore()
  }
  if (id === 'ironbelly') {
    g.strokeRect(26, 26, w - 52, h - 52)
    draw(c - 6, 118, 1.35)
    name(t.name, 236, 42, 206)
  } else if (id === 'quickhands') {
    name('Quick', 222, 40, 132)
    name('Hands', 276, 40, 126)
  } else if (id === 'sealegs') {
    for (const y of [96, 106]) {
      g.lineWidth = y > 100 ? 3 : 5
      g.beginPath()
      for (let i = 0; i <= 40; i++) {
        const x = (i / 40) * w
        if (i) g.lineTo(x, y + 9 + 8 * Math.sin(i * 0.94))
        else g.moveTo(x, y + 9)
      }
      g.stroke()
    }
    draw(c, 152, 1.2)
    name(t.name, 236, 44, 236)
  } else {
    // The name runs round the ring, half above and half below.
    g.beginPath()
    g.arc(c, h / 2, 133, 0, 7)
    g.stroke()
    g.beginPath()
    g.arc(c, h / 2, 58, 0, 7)
    g.stroke()
    for (const [text, up] of [
      ['SECOND', 1],
      ['WIND', -1],
    ] as const)
      for (let i = 0; i < text.length; i++) {
        const a = (i - (text.length - 1) / 2) * 0.375 * up
        g.save()
        g.translate(c + Math.sin(a) * 96 * up, h / 2 - Math.cos(a) * 96 * up)
        g.rotate(a)
        letters(g, text[i], 0, 17, { size: 34, weight: 0.21, align: 'center' })
        g.restore()
      }
    for (const s of [-1, 1]) {
      g.beginPath()
      g.arc(c + s * 96, h / 2 + 8, 6, 0, 7)
      g.fill()
    }
  }
  weather(g, w, h, id.length * 7)
}
/** An enamel card with a number that hangs from its hole. A blank is no card at all, only its hook. */
function card(look: Look, n: string): THREE.BufferGeometry {
  const k = new Kit(),
    mid = -0.0025 - CARD.h / 2
  k.add(
    'bright',
    pipe(
      [
        [0, 0.004, 0],
        [0, 0, 0.004],
        [0, -0.006, 0.002],
      ],
      0.0012,
      4,
    ),
  )
  if (n !== ' ')
    k.box('plain', CARD.w, CARD.h, 0.0016, { at: [0, mid, 0], color: 0xd9d0b8, bevel: 0.0004 }).add(
      'sign',
      picture(
        CARD.w - 0.001,
        CARD.h - 0.001,
        look.sheet.picture(`card:${n}`, 72, 160, (g, w, h) => {
          g.fillStyle = '#e4dcc4'
          g.fillRect(-2, -2, w + 4, h + 4)
          g.strokeStyle = g.fillStyle = '#1b1c1c'
          g.lineWidth = 2.5
          g.strokeRect(5, 5, w - 10, h - 10)
          g.beginPath()
          g.arc(w / 2, 12, 3.5, 0, 7)
          g.fill()
          // The brush adds its own width to the height.
          const high = (CARD.digit / CARD.h) * h,
            brush = 17
          letters(g, n, w / 2, h - 14 - brush / 2, {
            size: high - brush,
            weight: brush / (high - brush),
            align: 'center',
            fit: 33,
          })
          weather(g, w, h, +n * 31 + 5)
        }),
      ),
      { at: [0, mid, 0.0012] },
    )
  return k.geometry({ at: [0, 0.57, 0.28], color: 0xfff2dc, power: 0.16 })
}
/** Metres: where the strip light hangs before the slots, the lowest and the highest slot, how far the light is seen to reach. */
export const SPILL = { lamp: 1.85, gap: 0.115, low: 1.545, high: 1.79, slots: 8, reach: 2.3, wide: 1.25 } as const
/** Three pictures of light on one part of the sheet: the stripes that fall through the slots, the pool before an open door, and a wisp of steam. */
function lightPictures(look: Look): { stripes: Rect; pool: Rect; puff: Rect } {
  const W = 400,
    H = 160,
    all = look.sheet.picture('spill', W, H, g => {
      const lands = (y: number) => y / ((SPILL.lamp - y) / SPILL.gap),
        step = (SPILL.high - SPILL.low) / SPILL.slots,
        w = 128
      const row = (x: number, y: number, half: number, strong: number, soft: number) => {
        const side = g.createLinearGradient(x + w / 2 - half, 0, x + w / 2 + half, 0)
        for (const [at, a] of [
          [0, 0],
          [soft, 0.75],
          [0.5, 1],
          [1 - soft, 0.75],
          [1, 0],
        ])
          side.addColorStop(at, `rgba(255,255,255,${(a * strong).toFixed(3)})`)
        g.fillStyle = side
        g.fillRect(x, y, w, 1)
      }
      for (let y = 0; y < H; y++) {
        const z = ((y + 0.5) / H) * SPILL.reach
        let sum = 0
        for (let i = 0; i < SPILL.slots; i++) {
          const a = lands(SPILL.low + i * step),
            b = lands(SPILL.low + (i + 0.62) * step),
            soft = 0.018 + 0.03 * z
          sum += clamp((z - a) / soft + 0.5) * clamp((b - z) / soft + 0.5)
        }
        row(
          0,
          y,
          w * (0.16 + (0.3 * z) / SPILL.reach),
          sum * (0.35 + 0.65 * Math.min(1, (0.62 / z) ** 1.6)) * clamp((SPILL.reach - z) / 0.5),
          0.22,
        )
        row(
          134,
          y,
          w * Math.min(0.5, 0.15 + (0.62 * z) / SPILL.reach),
          (0.12 + 0.88 * Math.min(1, (0.55 / z) ** 1.5)) * clamp((SPILL.reach - z) / 1.5),
          0.34,
        )
      }
      // A floor is rough and dirty, and takes the light unevenly.
      g.save()
      g.beginPath()
      g.rect(134, 0, w, H)
      g.clip()
      g.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 420; i++) {
        const big = i < 60,
          r = (big ? 9 : 1.4) * (0.6 + noise(i * 7)),
          x = 134 + noise(i) * w,
          y = noise(i * 3 + 1) * H,
          c = g.createRadialGradient(x, y, 0, x, y, r)
        c.addColorStop(0, `rgba(0,0,0,${(big ? 0.38 : 0.5) * noise(i * 5)})`)
        c.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = c
        g.fillRect(x - r, y - r, r * 2, r * 2)
      }
      g.restore()
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4,
          d = 34 * Math.sqrt(noise(i)),
          r = 22 - d * 0.25,
          x = 332 + Math.cos(a) * d,
          y = 80 + Math.sin(a) * d,
          c = g.createRadialGradient(x, y, 0, x, y, r)
        c.addColorStop(0, `rgba(255,255,255,${0.1 + 0.16 * noise(i * 3)})`)
        c.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = c
        g.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }),
    at = (x: number, y: number, w: number, h: number): Rect => ({
      u0: mix(all.u0, all.u1, x / W),
      u1: mix(all.u0, all.u1, (x + w) / W),
      v0: mix(all.v1, all.v0, (y + h) / H),
      v1: mix(all.v1, all.v0, y / H),
    })
  return { stripes: at(0, 0, 128, H), pool: at(134, 0, 128, H), puff: at(268, 16, 128, 128) }
}
/** The strip light falls out through the slots and lies on the floor in stripes, each further away and wider than the one before. Behind an open door it is one wide pool. */
function spill(
  look: Look,
  spot: PerkSpot,
  front: number,
  color: number,
  world: World,
  root: THREE.Object3D,
  light: { stripes: Rect; pool: Rect },
): { stripes: Piece | null; pool: Piece | null } {
  // Only as far as there is flat floor and nothing stands on it.
  let far = clearance(world, spot, [0, 0.3, front + 0.05], [0, 0, 1], SPILL.reach)
  for (let z = 0.3; z < far; z += 0.2)
    for (const x of [-0.4, 0, 0.4])
      if (Math.abs(clearance(world, spot, [x, 0.5, front + z], [0, -1, 0], 1) - 0.5) > 0.03)
        far = Math.min(far, z - 0.2)
  if (far < 0.5) return { stripes: null, pool: null }
  // Foot of the picture at the far end: v runs from there to the locker.
  const lay = (r: Rect, wide: number, shade: number, y: number, power: (i: number) => number) => {
    const o = new THREE.Object3D()
    o.name = 'locker-spill'
    root.add(o)
    return look.decal.add(
      o,
      ...glows(
        { ...r, v0: r.v1 - ((r.v1 - r.v0) * far) / SPILL.reach },
        wide,
        far,
        new THREE.Color(color).multiplyScalar(shade),
        power,
        LIGHTS,
      ).map(g => g.rotateX(-Math.PI / 2).translate(0, y, front + far / 2)),
    )
  }
  return {
    stripes: lay(light.stripes, SPILL.wide, 0.42, 0.006, i => 1 - smooth(i / (LIGHTS - 1))),
    pool: lay(light.pool, 1.9, 0.3, 0.007, i => 0.34 * smooth(i / (LIGHTS - 1))),
  }
}
/** One dented door: two rows of louvres, a latch, a number. Its hinge is on the left at x - w / 2. */
function lockerDoor(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: number,
  seed: number,
  lit: boolean,
) {
  const iw = w - 0.012,
    ih = h - 0.02,
    slot = (n: number) => y + h - 0.16 - n * 0.032
  // The leaf has real slots, so that light inside shows through them.
  // Its lower part is one sheet, and somebody's boots have been at it.
  const dents: Dent[] = []
  for (let i = 0; i < 5; i++)
    dents.push([
      jitter(seed * 3 + i) * iw * 0.36,
      (noise(seed + i * 5) - 0.56) * ih * 0.7,
      0.05 + noise(seed * 7 + i) * 0.09,
      0.005 + noise(seed * 5 + i) * 0.009,
    ])
  k.add('paint', sheetMetal(iw, ih - 0.36, 0.014, dents, seed), {
    at: [x, y + (ih - 0.36) / 2 + 0.01, z + 0.008],
    color,
  })
    .box('paint', iw - 0.004, ih - 0.364, 0.003, { at: [x, y + (ih - 0.36) / 2 + 0.01, z - 0.0065], color, shade: 0.8 })
    .box('paint', iw, 0.1, 0.016, { at: [x, y + h - 0.06, z], color })
  for (const s of [-1, 1]) k.box('paint', 0.06, 0.27, 0.016, { at: [x + s * (iw / 2 - 0.03), y + h - 0.24, z], color })
  for (let i = 0; i < 8; i++)
    k.box('paint', iw - 0.1, 0.028, 0.004, {
      at: [x, slot(i) + 0.022 - 0.012, z + 0.006],
      rot: [-0.75, 0, 0],
      color,
      shade: lit ? 1 : 0.7,
      bevel: 0.001,
    })
  if (!lit) k.box('paint', iw - 0.09, 0.27, 0.004, { at: [x, y + h - 0.24, z - 0.008], color: 0x0c0f10 })
  // Stiffening ribs.
  for (const s of [-1, 1])
    k.box('paint', 0.012, ih - 0.44, 0.008, {
      at: [x + s * (iw / 2 - 0.03), y + (ih - 0.4) / 2, z + 0.01],
      color,
      shade: 0.9,
    })
  k.box('steel', 0.03, 0.1, 0.01, { at: [x + w / 2 - 0.055, y + Math.min(0.95, h * 0.6), z + 0.012] })
  for (const v of [0.18, h - 0.42]) k.rod('steel', 0.008, 0.09, { at: [x - w / 2 + 0.006, y + v, z + 0.008], seg: 8 })
}
