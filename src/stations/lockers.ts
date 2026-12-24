// The staff canteen lockers. One of each row still has a key in it, and behind it is a tin.
import * as THREE from 'three'
import type { Ctx, PerkId } from '../contract.ts'
import { clamp, jitter, Kit, lathe, mix, noise, picture, pipe, smooth } from './build.ts'
import { letters, weather } from './letters.ts'
import type { Look, Rect } from './materials.ts'
import { anchor, show, wallAt, type Station } from './place.ts'

export interface TinLook { name: string; line: string; color: string; ink: string; glow: number; cost: number }
/** cost is only what the tag says before rules has a price of its own. */
export const TINS: Record<PerkId, TinLook> = {
  ironbelly: { name: 'Ironbelly', line: 'Whale & barley stew', color: '#a8321f', ink: '#f3e3bf', glow: 0xff5a30, cost: 2500 },
  quickhands: { name: 'Quick Hands', line: 'Sprats in mustard', color: '#d39a1e', ink: '#22180a', glow: 0xffc23a, cost: 2000 },
  sealegs: { name: 'Sea Legs', line: 'Eel in sour brine', color: '#1f7a78', ink: '#eef3df', glow: 0x35e0cf, cost: 1500 },
  secondwind: { name: 'Second Wind', line: 'Cod liver & rum', color: '#54407f', ink: '#efe6f6', glow: 0xa77bff, cost: 3000 },
}
/** Seconds: the key, the door, the tin in the hands, and the whole of it. */
export const EAT = { key: 0.25, door: 0.55, total: 2.3 }

/** The label that goes round a tin: a band of colour, a drawn fish or sign and the name. */
export function label(look: Look, id: PerkId): Rect {
  const t = TINS[id]
  return look.sheet.picture(`tin:${id}`, 640, 200, (g, w, h) => {
    g.fillStyle = t.color; g.fillRect(-2, -2, w + 4, h + 4)
    g.fillStyle = t.ink; g.fillRect(0, 14, w, 5); g.fillRect(0, h - 19, w, 5)
    for (const o of [0, w / 2]) {
      g.save(); g.translate(o + w / 4, 0); g.strokeStyle = g.fillStyle = t.ink; g.lineCap = g.lineJoin = 'round'
      emblem(g, id, 0, 66)
      letters(g, t.name, 0, 146, { size: 34, weight: 0.2, align: 'center', fit: 270 }); letters(g, t.line, 0, 170, { size: 13, weight: 0.13, align: 'center', fit: 250 })
      g.restore()
    }
    weather(g, w, h, t.cost)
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
  k.add('steel', lathe([[0, 0.002], [r - 0.003, 0.002], [r - 0.003, 0.002], [r + 0.0015, 0], [r + 0.002, 0.004], [r, 0.008]], 28), { color: 0xe8e6dd, clean: true })
  k.add('steel', lathe([[r, h - 0.008], [r + 0.002, h - 0.004], [r + 0.0015, h], [r - 0.003, h - 0.002], [r - 0.003, h - 0.004], ...(lid ? [[r - 0.003, h - 0.004], [0, h - 0.004]] as [number, number][] : [])], 28), { color: 0xe8e6dd, clean: true })
  return k
}

interface Locker { perk: PerkId; root: THREE.Group; door: THREE.Object3D; key: THREE.Object3D; tin: THREE.Object3D; open: number; was: number; owned: boolean; since: number }
export interface Lockers extends Station { open(p: PerkId): boolean; eating: boolean }

export function createLockers(ctx: Ctx, look: Look): Lockers {
  const lockers: Locker[] = [], W = 0.36, H = 1.82, D = 0.46, base = 0.12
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
    root.add(body.mesh(look.mats, 'lockers'))
    // The inside of the middle one, pale and lit by its own lamp, so that the light comes out through the louvres.
    const inside = new Kit(), lamp = { at: [0, base + H - 0.09, front - 0.12] as const, color: t.glow, power: 0.75 }, pale = 0xcfd8d2
    inside.box('paint', W - 0.03, H - 0.03, 0.004, { at: [0, base + H / 2, z + 0.016], color: pale }).box('paint', W - 0.03, 0.006, D - 0.05, { at: [0, base + 1.329, z + D / 2 - 0.02], color: pale }).box('paint', W - 0.03, 0.006, D - 0.05, { at: [0, base + 0.016, z + D / 2 - 0.02], color: pale })
    for (const s of [-1, 1]) inside.box('paint', 0.004, H - 0.03, D - 0.04, { at: [s * (W / 2 - 0.016), base + H / 2, z + D / 2 - 0.02], color: pale })
    inside.box('steel', 0.012, 0.02, 0.012, { at: [0, base + 1.24, z + 0.03] })
    const light = inside.mesh(look.mats, 'locker-light', lamp); root.add(light)
    const leaf = new Kit(); lockerDoor(leaf, W / 2, 0, 0, W, H, grey[1], k, true)
    const pic = look.sheet.picture(`locker:${spot.perk}`, 256, 192, (g, w, h) => {
      g.fillStyle = t.color; g.fillRect(-2, -2, w + 4, h + 4); g.strokeStyle = g.fillStyle = t.ink; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18)
      emblem(g, spot.perk, w / 2, 52); letters(g, t.name, w / 2, 118, { size: 27, weight: 0.19, align: 'center', fit: w - 40 }); letters(g, String(t.cost), w / 2, 166, { size: 34, weight: 0.2, align: 'center', hand: 0.6 }); weather(g, w, h, k)
    })
    leaf.add('sign', picture(0.25, 0.1875, pic), { at: [W / 2, 1.02, 0.017] })
    const door = leaf.mesh(look.mats, 'locker-door'); door.position.set(-W / 2, base, front); root.add(door)
    const kk = new Kit(); kk.rod('brass', 0.0035, 0.05, { rot: [Math.PI / 2, 0, 0] }).add('brass', lathe([[0.011, -0.0025], [0.02, -0.0025], [0.02, 0.0025], [0.011, 0.0025], [0.011, -0.0025]], 16), { at: [0, 0, 0.042], rot: [0, 0, Math.PI / 2] })
    kk.add('steel', pipe([[0, 0, 0.056], [0, -0.03, 0.06], [0, -0.05, 0.058]], 0.0015, 5)).add('sign', lathe([[0, -0.0012], [0.019, -0.0012], [0.019, 0.0012], [0, 0.0012]], 16), { at: [0, -0.066, 0.058], rot: [Math.PI / 2, 0, 0], color: 0x000000 })
    const key = kk.mesh(look.mats, 'locker-key'); key.position.set(W - 0.055, 0.93, 0.022); door.add(key)
    const can = tin(look, spot.perk).mesh(look.mats, 'tin', { at: [0, 0.32, 0.14], color: t.glow, power: 0.35 }); can.scale.setScalar(1.35); can.position.set(0, base + 1.326, z + D * 0.55); can.rotation.y = 1.9; root.add(can)
    show(ctx, root)
    lockers.push({ perk: spot.perk, root, door, key, tin: can, open: 0, was: 0, owned: false, since: -1 })
  }
  // The short moment in the hands: the tin comes up, the key winds its lid off, it is tipped and gone.
  const hand = new THREE.Group(); hand.name = 'stations:eat'; hand.visible = false; ctx.scene.add(hand)
  const cans = new Map<PerkId, THREE.Group>(), winder = new Kit()
  for (const l of lockers) if (!cans.has(l.perk)) { const g = tin(look, l.perk, false).mesh(look.mats, `eat:${l.perk}`); g.visible = false; g.scale.setScalar(1.1); hand.add(g); cans.set(l.perk, g) }
  winder.rod('steel', 0.003, 0.09, { clean: true }).add('steel', lathe([[0.004, -0.0015], [0.036, -0.0015], [0.036, 0.0015], [0.004, 0.0015]], 24), { at: [0, -0.03, 0], color: 0xf0eee6, clean: true }).add('steel', pipe([[-0.014, 0.05, 0], [0, 0.066, 0], [0.014, 0.05, 0], [0, 0.043, 0]], 0.0028, 6, 16, true), { clean: true })
  const wind = winder.mesh(look.mats, 'eat:key'); hand.add(wind)
  let eat = -1, what: PerkId = 'ironbelly', busy = false
  const eye = new THREE.Vector3(), q = new THREE.Quaternion(), away = new THREE.Vector3()
  const setBusy = (b: boolean) => { if (b !== busy) { busy = b; ctx.weapons.setBusy(b) } }
  const stop = () => { eat = -1; hand.visible = false; setBusy(false) }
  ctx.bus.on('perk', e => {
    if (!e.owned) return
    what = e.perk; eat = 0; setBusy(true); for (const [id, g] of cans) g.visible = id === what
  })
  ctx.bus.on('player:down', e => { if (!e.revives) stop() })
  return {
    open: p => lockers.some(l => l.perk === p && l.open > 0.5), get eating() { return eat >= 0 },
    reset() { stop(); for (const l of lockers) { l.owned = ctx.rules.perks.has(l.perk); l.open = l.was = l.owned ? 1 : 0; l.since = l.owned ? 9 : -1; put(l, l.open) } },
    step(dt) {
      for (const l of lockers) {
        const own = ctx.rules.perks.has(l.perk)
        if (own !== l.owned) { l.owned = own; l.since = own ? 0 : -1 }
        if (l.since >= 0) l.since += dt
        l.was = l.open; const to = own ? smooth(l.since, EAT.key, EAT.key + EAT.door) : 0
        l.open = own ? Math.max(l.open, to) : Math.max(0, l.open - dt * 1.6)
      }
      if (eat >= 0) { eat += dt; if (eat >= EAT.total || !ctx.player.alive) stop() }
    },
    frame(t) {
      for (const l of lockers) put(l, mix(l.was, l.open, clamp(1 - (ctx.now - t) * 60)))
      const s = eat - Math.max(0, ctx.now - t); hand.visible = eat >= 0 && s > EAT.key + 0.15
      if (!hand.visible) return
      const u = clamp((s - EAT.key - 0.15) / (EAT.total - EAT.key - 0.15)), up = smooth(u, 0, 0.2), drink = smooth(u, 0.5, 0.68), gone = smooth(u, 0.86, 1), can = cans.get(what)
      ctx.camera.getWorldPosition(eye); ctx.camera.getWorldQuaternion(q); hand.position.copy(eye); hand.quaternion.copy(q)
      const turn = clamp((u - 0.18) / 0.3) * Math.PI * 5
      if (can) {
        away.set(mix(-0.05, 0, drink), mix(-0.42, -0.17, up) + drink * 0.05 - gone * 0.4, mix(-0.3, -0.27, drink) + drink * 0.05); can.position.copy(away); can.rotation.set(0.25 - drink * 0 + drink * 1.15 + Math.sin(u * 60) * 0.02 * drink, 1.2 + jitter(1) * 0.1, 0, 'XYZ')
        const off = smooth(u, 0.46, 0.56); wind.visible = u > 0.12 && off < 1
        wind.position.set(away.x + 0.012 + off * 0.12, away.y + 0.14 + off * 0.02 - off * off * 0.3, away.z + 0.03); wind.rotation.set(0.25, turn, off * 1.4)
      }
    },
  }
  function put(l: Locker, k: number) {
    const turn = l.since < 0 ? 0 : smooth(l.since, 0, EAT.key)
    l.key.rotation.z = -turn * Math.PI / 2; l.door.rotation.y = -k * 1.95
    l.tin.visible = !(l.since > EAT.key + EAT.door * 0.75)
  }
}
/** One dented door: two rows of louvres, a latch, a number. Its hinge is on the left at x - w / 2. */
function lockerDoor(k: Kit, x: number, y: number, z: number, w: number, h: number, color: number, seed: number, lit: boolean) {
  const iw = w - 0.012, ih = h - 0.02, slot = (n: number) => y + h - 0.16 - n * 0.032
  // The leaf has real slots, so that light inside shows through them.
  k.box('paint', iw, ih - 0.36, 0.016, { at: [x, y + (ih - 0.36) / 2 + 0.01, z], color }).box('paint', iw, 0.1, 0.016, { at: [x, y + h - 0.06, z], color })
  for (const s of [-1, 1]) k.box('paint', 0.06, 0.27, 0.016, { at: [x + s * (iw / 2 - 0.03), y + h - 0.24, z], color })
  for (let i = 0; i < 8; i++) k.box('paint', iw - 0.1, 0.028, 0.004, { at: [x, slot(i) + 0.022 - 0.012, z + 0.006], rot: [-0.75, 0, 0], color, shade: lit ? 1 : 0.7, bevel: 0.001 })
  if (!lit) k.box('paint', iw - 0.09, 0.27, 0.004, { at: [x, y + h - 0.24, z - 0.008], color: 0x0c0f10 })
  // Stiffening ribs and dents that somebody's boots made.
  for (const s of [-1, 1]) k.box('paint', 0.012, ih - 0.44, 0.008, { at: [x + s * (iw / 2 - 0.03), y + (ih - 0.4) / 2, z + 0.01], color, shade: 0.9 })
  for (let i = 0; i < 3; i++) k.add('paint', lathe([[0, -0.004], [0.03 + noise(seed + i) * 0.03, 0.0005], [0.05 + noise(seed + i) * 0.05, 0.001]], 14), { at: [x + jitter(seed * 3 + i) * 0.08, y + 0.2 + noise(seed + i * 5) * 0.5, z + 0.0088], rot: [Math.PI / 2, 0, noise(i) * 6], scale: [1, 1, 1.5], color, shade: 0.72 })
  k.box('steel', 0.03, 0.1, 0.01, { at: [x + w / 2 - 0.055, y + 0.95, z + 0.012] })
  for (const v of [0.18, h - 0.42]) k.rod('steel', 0.008, 0.09, { at: [x - w / 2 + 0.006, y + v, z + 0.008], seg: 8 })
}
