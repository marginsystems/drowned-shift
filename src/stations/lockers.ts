// The staff canteen lockers. One of each row still has a key in it, and behind it is a tin.
import * as THREE from 'three'
import type { Ctx, PerkId, World } from '../contract.ts'
import type { Piece } from './batch.ts'
import { clamp, jitter, Kit, lathe, mix, noise, picture, pipe, sheetMetal, smooth, type Dent } from './build.ts'
import { letters, weather } from './letters.ts'
import type { Look, Rect } from './materials.ts'
import { anchor, clearance, show, wallAt, type Station } from './place.ts'

export interface TinLook { name: string; line: string; color: string; ink: string; glow: number }
/** What a tin costs is not here: the cards on its locker ask rules. */
export const TINS: Record<PerkId, TinLook> = {
  ironbelly: { name: 'Ironbelly', line: 'Whale & barley stew', color: '#a8321f', ink: '#f3e3bf', glow: 0xff5a30 },
  quickhands: { name: 'Quick Hands', line: 'Sprats in mustard', color: '#d39a1e', ink: '#22180a', glow: 0xffc23a },
  sealegs: { name: 'Sea Legs', line: 'Eel in sour brine', color: '#1f7a78', ink: '#eef3df', glow: 0x35e0cf },
  secondwind: { name: 'Second Wind', line: 'Cod liver & rum', color: '#54407f', ink: '#efe6f6', glow: 0xa77bff },
}
/** Seconds: the key, the door, the tin in the hands, and the whole of it. */
export const EAT = { key: 0.25, door: 0.55, total: 2.3 }

/** The label that goes round a tin: a band of colour, a drawn fish or sign and the name. */
export function label(look: Look, id: PerkId): Rect {
  const t = TINS[id]
  return look.sheet.picture(`tin:${id}`, 500, 200, (g, w, h) => {
    g.fillStyle = t.color; g.fillRect(-2, -2, w + 4, h + 4)
    g.fillStyle = t.ink; g.fillRect(0, 14, w, 5); g.fillRect(0, h - 19, w, 5)
    for (const o of [0, w / 2]) {
      g.save(); g.translate(o + w / 4, 0); g.strokeStyle = g.fillStyle = t.ink; g.lineCap = g.lineJoin = 'round'
      emblem(g, id, 0, 66)
      letters(g, t.name, 0, 146, { size: 34, weight: 0.2, align: 'center', fit: 215 }); letters(g, t.line, 0, 170, { size: 13, weight: 0.13, align: 'center', fit: 205 })
      g.restore()
    }
    weather(g, w, h, t.name.length * 250)
  })
}
function emblem(g: CanvasRenderingContext2D, id: PerkId, x: number, y: number) {
  g.save(); g.translate(x, y); g.lineWidth = 5; g.beginPath()
  if (id === 'ironbelly') { g.ellipse(-8, 0, 52, 24, 0, 0.35, 5.95); g.moveTo(40, -9); g.quadraticCurveTo(58, -6, 66, -26); g.moveTo(40, 9); g.quadraticCurveTo(60, 4, 74, -16); g.moveTo(-36, -4); g.lineTo(-35, -4); g.moveTo(-58, 8); g.quadraticCurveTo(-40, 14, -22, 8) }
  else if (id === 'quickhands') for (const o of [-20, 0, 20]) { g.moveTo(-48 + o * 0.6, o); g.quadraticCurveTo(-6 + o * 0.6, o - 15, 34 + o * 0.6, o); g.quadraticCurveTo(-6 + o * 0.6, o + 13, -48 + o * 0.6, o); g.moveTo(34 + o * 0.6, o); g.lineTo(50 + o * 0.6, o - 8); g.moveTo(34 + o * 0.6, o); g.lineTo(50 + o * 0.6, o + 8) }
  else if (id === 'sealegs') { g.moveTo(-66, 10); for (let i = 0; i < 4; i++) g.quadraticCurveTo(-50 + i * 34, i % 2 ? 34 : -22, -32 + i * 34, i % 2 ? 10 : 6); g.moveTo(-60, -20); g.lineTo(-40, -20); g.moveTo(10, 28); g.lineTo(36, 28) }
  else { g.arc(0, 0, 30, -2.6, 1.9); g.moveTo(-26, -15); g.lineTo(-40, -8); g.moveTo(-26, -15); g.lineTo(-20, -30); g.moveTo(0, -14); g.lineTo(0, 2); g.lineTo(13, 9) }
  g.stroke(); g.restore()
}
/** A tin 74 mm across and 110 mm high, its foot at the origin, with the label round it. */
export function tin(look: Look, id: PerkId, lid = true): Kit {
  const r = 0.037, h = 0.1, k = new Kit(), lab = label(look, id), side = lathe([[r, 0.008], [r, h - 0.008]], 28)
  for (let i = 0; i < side.uv.length; i += 2) { const n = (i / 2) % 29 / 28; side.uv[i] = mix(lab.u1, lab.u0, n); side.uv[i + 1] = i / 2 < 29 ? lab.v0 : lab.v1 }
  k.add('sign', side)
  k.add('bright', lathe([[0, 0.002], [r - 0.003, 0.002], [r - 0.003, 0.002], [r + 0.0015, 0], [r + 0.002, 0.004], [r, 0.008]], 28), { color: 0xe8e6dd })
  k.add('bright', lathe([[r, h - 0.008], [r + 0.002, h - 0.004], [r + 0.0015, h], [r - 0.003, h - 0.002], [r - 0.003, h - 0.004], ...(lid ? [[r - 0.003, h - 0.004], [0, h - 0.004]] as [number, number][] : [])], 28), { color: 0xe8e6dd })
  return k
}
/** The same tin without its lid, and with something in it. */
function opened(look: Look, id: PerkId): Kit {
  const k = tin(look, id, false), r = 0.034, h = 0.078, food = { ironbelly: [0x4a1f0c, 0x7a4a22], quickhands: [0x8a6414, 0xaab0ae], sealegs: [0x3e4a24, 0x23302a], secondwind: [0x5a3a16, 0xc9a86a] }[id]
  k.add('bright', lathe([[r, 0.0965], [r, h]], 28), { color: 0xb8b4a6 }).add('plain', lathe([[r, h], [r * 0.6, h + 0.002], [0, h + 0.0025]], 20), { color: food[0], rough: 0.2 })
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * 0.72 * Math.sqrt(noise(i + food[0])); k.add('plain', lathe([[0.0085, -0.004], [0.007, 0.003], [0.003, 0.0055], [0, 0.006]], 8), { at: [Math.cos(a) * d, h + 0.001, Math.sin(a) * d], rot: [0, i, 0], scale: [id === 'ironbelly' ? 1 : 1.9, 1, 0.8], color: i % 3 ? food[1] : food[0], rough: 0.25 }) }
  return k
}

type PerkSpot = World['perks'][number]
interface Locker { spot: PerkSpot; cards: Piece[]; cost: number; perk: PerkId; root: THREE.Group; door: THREE.Object3D; key: THREE.Object3D; tin: THREE.Object3D; open: number; was: number; owned: boolean; since: number }
export interface Lockers extends Station { open(p: PerkId): boolean; eating: boolean }

export function createLockers(ctx: Ctx, look: Look): Lockers {
  const lockers: Locker[] = [], W = 0.36, H = 1.82, D = 0.46, base = 0.12
  const faces = [...'0123456789 '].map(n => card(look, n))
  for (const spot of ctx.world.perks) {
    const root = anchor(spot, `tin:${spot.id}`), z = Math.max(wallAt(ctx.world, spot, 0, 1), wallAt(ctx.world, spot, 0.5, 1)), body = new Kit(), t = TINS[spot.perk], grey = [0x6d8f88, 0x5f857e, 0x79928a], glow = new THREE.Color(t.glow), k = spot.perk.length
    const front = z + D
    for (let i = -1; i <= 1; i++) {
      const x = i * W, c = grey[i + 1]
      for (const s of [-1, 1]) body.box('paint', 0.012, H, D - 0.02, { at: [x + s * (W / 2 - 0.006), base + H / 2, z + D / 2 - 0.01], color: c, shade: 0.8 })
      body.box('paint', W, H, 0.01, { at: [x, base + H / 2, z + 0.006], color: c, shade: i ? 0.8 : 0.5 }).box('paint', W, 0.012, D - 0.02, { at: [x, base + 0.006, z + D / 2 - 0.01], color: c, shade: 0.6 })
      body.box('paint', W, 0.016, D, { at: [x, base + H, z + D / 2], color: c }).box('paint', W - 0.02, 0.01, D - 0.04, { at: [x, base + 1.32, z + D / 2 - 0.02], color: c, shade: 0.7 })
      if (i) lockerDoor(body, x, base, front, W, H, c, k + i, false)
    }
    // A sloping top, feet, and a bench rail.
    body.box('paint', W * 3 + 0.03, 0.014, D * 1.04, { at: [0, base + H + 0.09, z + D / 2], rot: [0.32, 0, 0], color: 0x6f8580 })
    for (const s of [-1, 1]) { body.box('paint', 0.012, 0.2, D * 0.9, { at: [s * (W * 1.5 - 0.002), base + H + 0.01, z + D / 2], color: 0x6f8580, shade: 0.7 }); for (const f of [0.05, D - 0.05]) body.box('steel', 0.04, base, 0.04, { at: [s * (W * 1.5 - 0.05), base / 2, z + f], shade: 0.7 }) }
    // Light in the tin's colour, on the shelf and out through the louvres.
    body.box('glow', W - 0.06, 0.008, 0.02, { at: [0, base + H - 0.03, front - 0.09], color: glow.clone().multiplyScalar(4) })
    root.add(body.mesh(look, 'lockers'))
    // The inside of the middle one, pale and lit by its own lamp, so that the light comes out through the louvres.
    const inside = new Kit(), lamp = { at: [0, base + H - 0.09, front - 0.12] as const, color: t.glow, power: 0.75 }, pale = 0xcfd8d2
    inside.box('paint', W - 0.03, H - 0.03, 0.004, { at: [0, base + H / 2, z + 0.016], color: pale }).box('paint', W - 0.03, 0.006, D - 0.05, { at: [0, base + 1.329, z + D / 2 - 0.02], color: pale }).box('paint', W - 0.03, 0.006, D - 0.05, { at: [0, base + 0.016, z + D / 2 - 0.02], color: pale })
    for (const s of [-1, 1]) inside.box('paint', 0.004, H - 0.03, D - 0.04, { at: [s * (W / 2 - 0.016), base + H / 2, z + D / 2 - 0.02], color: pale })
    inside.box('steel', 0.012, 0.02, 0.012, { at: [0, base + 1.24, z + 0.03] })
    const light = inside.mesh(look, 'locker-light', lamp); root.add(light)
    const leaf = new Kit(); lockerDoor(leaf, W / 2, 0, 0, W, H, grey[1], k, true)
    const pic = look.sheet.picture(`locker:${spot.perk}`, 256, 192, (g, w, h) => {
      g.fillStyle = t.color; g.fillRect(-2, -2, w + 4, h + 4); g.strokeStyle = g.fillStyle = t.ink; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18)
      g.save(); g.translate(w / 2, 74); g.scale(1.25, 1.25); emblem(g, spot.perk, 0, 0); g.restore(); letters(g, t.name, w / 2, 160, { size: 33, weight: 0.2, align: 'center', fit: w - 40 }); weather(g, w, h, k)
    })
    leaf.add('sign', picture(0.25, 0.1875, pic), { at: [W / 2, 1.05, 0.017] }).rod('bright', 0.0025, 0.25, { at: [W / 2 - 0.026, 0.934, 0.022], rot: [0, 0, Math.PI / 2], seg: 6 })
    const door = leaf.mesh(look, 'locker-door', { at: [W / 2, 1.5, 0.3], color: new THREE.Color(t.glow).lerp(new THREE.Color(0xffffff), 0.45), power: 0.16 }); door.position.set(-W / 2, base, front); root.add(door)
    const kk = new Kit(); kk.rod('brass', 0.0035, 0.05, { rot: [Math.PI / 2, 0, 0] }).add('brass', lathe([[0.011, -0.0025], [0.02, -0.0025], [0.02, 0.0025], [0.011, 0.0025], [0.011, -0.0025]], 16), { at: [0, 0, 0.042], rot: [0, 0, Math.PI / 2] })
    kk.add('steel', pipe([[0, 0, 0.056], [0, -0.03, 0.06], [0, -0.05, 0.058]], 0.0015, 5)).add('plain', lathe([[0, -0.0012], [0.019, -0.0012], [0.019, 0.0012], [0, 0.0012]], 16), { at: [0, -0.066, 0.058], rot: [Math.PI / 2, 0, 0], color: t.color, rough: 0.5 })
    const key = kk.mesh(look, 'locker-key'); key.position.set(W - 0.055, 0.93, 0.022); door.add(key)
    // The price hangs under it: five number cards on a rail, each with ten faces and an empty one.
    const cards = Array.from({ length: 5 }, (_, i) => { const o = new THREE.Object3D(); o.name = 'locker-card'; o.position.set(W / 2 - 0.026 + (i - 2) * 0.0485, 0.934, 0.0235); o.rotation.z = jitter(k * 5 + i) * 0.09; door.add(o); return look.solid.add(o, ...faces) })
    spill(look, spot, front, t.glow, ctx.world, root)
    const can = tin(look, spot.perk).mesh(look, 'tin', { at: [0, 0.32, 0.14], color: t.glow, power: 0.35 }); can.scale.setScalar(1.35); can.position.set(0, base + 1.326, z + D * 0.55); can.rotation.y = 1.9; root.add(can)
    show(look, root)
    lockers.push({ spot, cards, cost: 0, perk: spot.perk, root, door, key, tin: can, open: 0, was: 0, owned: false, since: -1 })
  }
  // The short moment in the hands: the left one brings the tin, the right one winds its lid off with the key, and it is tipped and gone.
  // Both groups look away from the player, as the modelled hands do.
  const hand = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group(); hand.name = 'stations:eat'; hand.visible = false; hand.add(left, right); look.root.add(hand)
  const cans = new Map<PerkId, THREE.Object3D>(), winder = new Kit(), holds = new Kit(), pinches = new Kit(), hold = look.shapes.get('hold'), pinch = look.shapes.get('pinch')
  for (const l of lockers) if (!cans.has(l.perk)) { const g = opened(look, l.perk).mesh(look, `eat:${l.perk}`, { at: [0, 0.24, 0], color: TINS[l.perk].glow, power: 0.035 }); g.visible = false; g.scale.setScalar(1.1); g.position.y = -0.055; left.add(g); cans.set(l.perk, g) }
  if (hold) holds.add('plain', hold)
  if (pinch) pinches.add('plain', pinch)
  left.add(holds.mesh(look, 'eat:left hand'))
  winder.rod('bright', 0.003, 0.09, {}).add('bright', lathe([[0.004, -0.0015], [0.016, -0.0015], [0.016, 0.0015], [0.004, 0.0015]], 24), { at: [0, -0.03, 0], color: 0xf0eee6 }).add('bright', pipe([[-0.014, 0.05, 0], [0, 0.066, 0], [0.014, 0.05, 0], [0, 0.043, 0]], 0.0028, 6, 16, true), {})
  const wind = winder.mesh(look, 'eat:key'), fingers = pinches.mesh(look, 'eat:right hand'); wind.position.y = -0.056; right.add(wind, fingers)
  const cap = new Kit(); cap.add('plain', lathe([[0, -0.0015], [0.034, -0.0015], [0.038, 0.002], [0.036, 0.003], [0.034, 0], [0.034, 0], [0.024, 0], [0.023, 0.0012], [0.021, 0], [0, 0]], 28), { color: 0x8f8d84, rough: 0.35 })
  const top = cap.mesh(look, 'eat:lid'); hand.add(top)
  let eat = -1, what: PerkId = 'ironbelly', busy = false
  const eye = new THREE.Vector3(), q = new THREE.Quaternion(), away = new THREE.Vector3(), v = new THREE.Vector3()
  // Rules lowers the gun too, while something is held, and lets it go in the very step in which the tin is bought. So this is said
  // again in every step, and the end of the meal does not raise a gun that rules has lowered for the next thing.
  const setBusy = (b: boolean) => { if (b || (busy && !(ctx.rules.progress > 0))) ctx.weapons.setBusy(b); busy = b }
  const stop = () => { eat = -1; hand.visible = false; setBusy(false) }
  ctx.bus.on('perk', e => {
    if (!e.owned) return
    what = e.perk; eat = 0; setBusy(true); for (const [id, g] of cans) g.visible = id === what
  })
  ctx.bus.on('player:down', e => { if (!e.revives) stop() })
  return {
    open: p => lockers.some(l => l.perk === p && l.open > 0.5), get eating() { return eat >= 0 },
    reset() { stop(); for (const l of lockers) { l.owned = ctx.rules.perks.has(l.perk); l.open = l.was = l.owned ? 1 : 0; l.since = l.owned ? 9 : -1; price(l, -1); price(l, asked(l)); put(l, l.open) } },
    step(dt) {
      for (const l of lockers) {
        price(l, asked(l))
        const own = ctx.rules.perks.has(l.perk)
        if (own !== l.owned) { l.owned = own; l.since = own ? 0 : -1 }
        if (l.since >= 0) l.since += dt
        l.was = l.open; const to = own ? smooth(l.since, EAT.key, EAT.key + EAT.door) : 0
        l.open = own ? Math.max(l.open, to) : Math.max(0, l.open - dt * 1.6)
      }
      if (eat >= 0) { eat += dt; if (eat >= EAT.total || !ctx.player.alive) stop(); else setBusy(true) }
    },
    frame(t) {
      for (const l of lockers) put(l, mix(l.was, l.open, clamp(1 - (ctx.now - t) * 60)))
      const s = eat - Math.max(0, ctx.now - t); hand.visible = eat >= 0 && s > EAT.key + 0.15
      if (!hand.visible) return
      const u = clamp((s - EAT.key - 0.15) / (EAT.total - EAT.key - 0.15)), up = smooth(u, 0, 0.2), drink = smooth(u, 0.5, 0.68), gone = smooth(u, 0.86, 1), can = cans.get(what)
      ctx.camera.getWorldPosition(eye); ctx.camera.getWorldQuaternion(q); hand.position.copy(eye); hand.quaternion.copy(q)
      if (!can) return
      away.set(mix(-0.045, 0, drink), mix(-0.5, -0.125, up) + drink * 0.05 - gone * 0.45, mix(-0.36, -0.29, drink))
      left.position.copy(away); left.rotation.set(0.22 + drink * 1.15 + Math.sin(u * 60) * 0.02 * drink, Math.PI, -0.1)
      // The key turns in strokes of the fingers. The tin turns with it, so that the strip comes off all the way round.
      const work = clamp((u - 0.17) / 0.3), stroke = work * 4, n = Math.min(3, Math.floor(stroke)), part = stroke - n, pull = smooth(part, 0, 0.65), off = smooth(u, 0.47, 0.58)
      can.rotation.y = 1.9 - (n + pull) / 4 * 4.6; wind.rotation.y = (n + pull) * 1.5; fingers.rotation.set(-0.5, (pull - smooth(part, 0.65, 1)) * 0.8 - 0.75, 0)
      right.visible = u > 0.06 && off < 1; const come = 1 - smooth(u, 0.06, 0.18), dx = come * 0.16 + off * 0.24, dy = off * 0.04 - off * off * 0.4 - come * 0.3
      right.position.set(away.x + 0.05 + dx, away.y + 0.118 + dy, away.z + 0.012); right.rotation.set(0.22, Math.PI, -off * 0.8)
      top.visible = off < 1; v.set(0, 0.055, 0).applyEuler(left.rotation); top.position.copy(away).add(v); top.rotation.set(0.22, 0, 0.1 - off * 1.1)
      if (off > 0) { top.position.x += dx; top.position.y += dy + 0.01 }
    },
  }
  /** What rules asks for this tin now, or -1 while nobody says: then the hooks are empty. */
  function asked(l: Locker): number { const { rules } = ctx, p = rules.prompt; return rules.priceOf?.(l.perk) ?? (p?.kind === 'perk' && p.id === l.spot.id ? p.cost : -1) }
  function price(l: Locker, cost: number) {
    if (l.cost === cost) return
    l.cost = cost; const digits = (cost < 0 ? '' : String(Math.min(cost, 99999))).padStart(5); l.cards.forEach((c, i) => look.solid.turn(c, digits[i] === ' ' ? 10 : +digits[i]))
  }
  function put(l: Locker, k: number) {
    const turn = l.since < 0 ? 0 : smooth(l.since, 0, EAT.key)
    l.key.rotation.z = -turn * Math.PI / 2; l.door.rotation.y = -k * 1.95
    l.tin.visible = !(l.since > EAT.key + EAT.door * 0.75)
  }
}
/** An enamel card with a number, 46 by 62 mm, that hangs from its hole. A blank is no card at all, only its hook. */
function card(look: Look, n: string): THREE.BufferGeometry {
  const k = new Kit(); k.add('bright', pipe([[0, 0.004, 0], [0, 0, 0.004], [0, -0.006, 0.002]], 0.0012, 4))
  if (n !== ' ') k.box('plain', 0.047, 0.063, 0.0016, { at: [0, -0.034, 0], color: 0xd9d0b8, bevel: 0.0004 }).add('sign', picture(0.046, 0.062, look.sheet.picture(`card:${n}`, 64, 86, (g, w, h) => {
    g.fillStyle = '#e4dcc4'; g.fillRect(-2, -2, w + 4, h + 4); g.strokeStyle = g.fillStyle = '#1b1c1c'; g.lineWidth = 2.5; g.strokeRect(5, 5, w - 10, h - 10); g.beginPath(); g.arc(w / 2, 11, 3, 0, 7); g.fill()
    letters(g, n, w / 2, 74, { size: 52, weight: 0.21, align: 'center' }); weather(g, w, h, +n * 31 + 5)
  })), { at: [0, -0.034, 0.0012] })
  return k.geometry({ at: [0, 0.57, 0.28], color: 0xfff2dc, power: 0.16 })
}
/** Metres: where the strip light hangs before the slots, the lowest and the highest slot, how far the light is seen to reach. */
export const SPILL = { lamp: 1.85, gap: 0.115, low: 1.545, high: 1.79, slots: 8, reach: 2.3, wide: 1.25 } as const
/** The strip light falls out through the slots and lies on the floor in stripes, each further away and wider than the one before. */
function spill(look: Look, spot: PerkSpot, front: number, color: number, world: World, root: THREE.Object3D) {
  // Only as far as there is flat floor and nothing stands on it.
  let far = clearance(world, spot, [0, 0.3, front + 0.05], [0, 0, 1], SPILL.reach)
  for (let z = 0.3; z < far; z += 0.2) for (const x of [-0.4, 0, 0.4]) if (Math.abs(clearance(world, spot, [x, 0.5, front + z], [0, -1, 0], 1) - 0.5) > 0.03) far = Math.min(far, z - 0.2)
  if (far < 0.5) return
  const r = look.sheet.picture('spill', 128, 160, (g, w, h) => {
    const lands = (y: number) => y / ((SPILL.lamp - y) / SPILL.gap), step = (SPILL.high - SPILL.low) / SPILL.slots
    for (let y = 0; y < h; y++) {
      const z = (y + 0.5) / h * SPILL.reach; let sum = 0
      for (let i = 0; i < SPILL.slots; i++) { const a = lands(SPILL.low + i * step), b = lands(SPILL.low + (i + 0.62) * step), soft = 0.018 + 0.03 * z; sum += clamp((z - a) / soft + 0.5) * clamp((b - z) / soft + 0.5) }
      const strong = sum * (0.35 + 0.65 * Math.min(1, (0.62 / z) ** 1.6)) * clamp((SPILL.reach - z) / 0.5), half = w * (0.16 + 0.3 * z / SPILL.reach), side = g.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0)
      for (const [at, a] of [[0, 0], [0.22, 0.75], [0.5, 1], [0.78, 0.75], [1, 0]]) side.addColorStop(at, `rgba(255,255,255,${(a * strong).toFixed(3)})`)
      g.fillStyle = side; g.fillRect(0, y, w, 1)
    }
  })
  // Foot of the picture at the far end: v runs from there to the locker.
  const k = new Kit(); k.add('decal', picture(SPILL.wide, far, { ...r, v0: r.v1 - (r.v1 - r.v0) * far / SPILL.reach }), { at: [0, 0.006, front + far / 2], rot: [-Math.PI / 2, 0, 0], color, shade: 0.42, lit: true })
  root.add(k.mesh(look, 'locker-spill'))
}
/** One dented door: two rows of louvres, a latch, a number. Its hinge is on the left at x - w / 2. */
function lockerDoor(k: Kit, x: number, y: number, z: number, w: number, h: number, color: number, seed: number, lit: boolean) {
  const iw = w - 0.012, ih = h - 0.02, slot = (n: number) => y + h - 0.16 - n * 0.032
  // The leaf has real slots, so that light inside shows through them.
  // Its lower part is one sheet, and somebody's boots have been at it.
  const dents: Dent[] = []; for (let i = 0; i < 5; i++) dents.push([jitter(seed * 3 + i) * iw * 0.36, (noise(seed + i * 5) - 0.56) * ih * 0.7, 0.05 + noise(seed * 7 + i) * 0.09, 0.005 + noise(seed * 5 + i) * 0.009])
  k.add('paint', sheetMetal(iw, ih - 0.36, 0.014, dents, seed), { at: [x, y + (ih - 0.36) / 2 + 0.01, z + 0.008], color }).box('paint', iw - 0.004, ih - 0.364, 0.003, { at: [x, y + (ih - 0.36) / 2 + 0.01, z - 0.0065], color, shade: 0.8 }).box('paint', iw, 0.1, 0.016, { at: [x, y + h - 0.06, z], color })
  for (const s of [-1, 1]) k.box('paint', 0.06, 0.27, 0.016, { at: [x + s * (iw / 2 - 0.03), y + h - 0.24, z], color })
  for (let i = 0; i < 8; i++) k.box('paint', iw - 0.1, 0.028, 0.004, { at: [x, slot(i) + 0.022 - 0.012, z + 0.006], rot: [-0.75, 0, 0], color, shade: lit ? 1 : 0.7, bevel: 0.001 })
  if (!lit) k.box('paint', iw - 0.09, 0.27, 0.004, { at: [x, y + h - 0.24, z - 0.008], color: 0x0c0f10 })
  // Stiffening ribs.
  for (const s of [-1, 1]) k.box('paint', 0.012, ih - 0.44, 0.008, { at: [x + s * (iw / 2 - 0.03), y + (ih - 0.4) / 2, z + 0.01], color, shade: 0.9 })
  k.box('steel', 0.03, 0.1, 0.01, { at: [x + w / 2 - 0.055, y + 0.95, z + 0.012] })
  for (const v of [0.18, h - 0.42]) k.rod('steel', 0.008, 0.09, { at: [x - w / 2 + 0.006, y + v, z + 0.008], seg: 8 })
}
