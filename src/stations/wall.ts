// The tool boards where the workers signed out what hangs there now: a chalk outline, a brass tag and a small lamp,
// and around it the tools that nobody has taken.
import * as THREE from 'three'
import type { Ctx, WeaponId } from '../contract.ts'
import { jitter, Kit, lathe, noise, picture, pipe, rod, type Lamp } from './build.ts'
import { letters } from './letters.ts'
import { lampLit, type Look, type Rect } from './materials.ts'
import { anchor, show, wallAt, type Station } from './place.ts'
import { TOOLS } from './tools.ts'

/** Metres. The weapon hangs a little below the eye, under it the tag, and on both sides of that the tools. */
export const WALL = { w: 1.36, h: 0.92, y: 1.3, long: 1.02, gun: 0.15, tag: -0.25, nails: -0.105 }

export interface Hung { object: THREE.Object3D; w: number; h: number }
/** A weapon turned side on, its barrel to the left, its middle at the origin. Null while its part is still a stub. */
export function hang(ctx: Ctx, id: WeaponId, long = WALL.long): Hung | null {
  const model = ctx.weapons.model(id), size = new THREE.Box3().setFromObject(model), s = size.getSize(new THREE.Vector3())
  if (size.isEmpty() || s.length() < 0.01) return null
  const turn = new THREE.Group(), out = new THREE.Group(), side = s.z >= s.x
  model.position.sub(size.getCenter(new THREE.Vector3())); turn.add(model); if (side) turn.rotation.y = Math.PI / 2
  const w = side ? s.z : s.x, k = Math.min(1, long / w)
  out.add(turn); out.scale.setScalar(k); out.traverse(o => { o.castShadow = true; o.receiveShadow = true })
  return { object: out, w: w * k, h: s.y * k }
}
/** The outlines of a hung weapon and of the tools, drawn round them with chalk. w and h are the board in metres, y is where the weapon hangs. */
function chalk(look: Look, key: string, hung: Hung | null, y: number, tools: readonly { shape: THREE.BufferGeometry; x: number; y: number }[], w: number, h: number): Rect {
  const px = 544, py = Math.round(px * h / w)
  return look.sheet.picture(`chalk:${key}`, px, py, g => {
    const layer = document.createElement('canvas'); layer.width = px; layer.height = py
    const c = layer.getContext('2d')!, to = (x: number, y: number): [number, number] => [(x / w + 0.5) * px, (0.5 - y / h) * py]
    c.lineJoin = 'round'
    const a = new THREE.Vector3(), p: [number, number][] = [[0, 0], [0, 0], [0, 0]], line = (wide: number, thin: number) => {
      c.strokeStyle = c.fillStyle = '#e8e6da'; c.lineWidth = wide; c.stroke(); c.globalCompositeOperation = 'destination-out'; c.lineWidth = thin; c.stroke(); c.fill(); c.globalCompositeOperation = 'source-over'
    }
    const trace = (g: THREE.BufferGeometry, put: () => void) => {
      const at = g.getAttribute('position'), ix = g.index, many = ix ? ix.count : at.count, skip = Math.max(1, Math.floor(many / 3 / 9000)) * 3
      for (let i = 0; i + 2 < many; i += skip) { for (let k = 0; k < 3; k++) { a.fromBufferAttribute(at, ix ? ix.getX(i + k) : i + k); put(); p[k] = to(a.x, a.y) } c.moveTo(...p[0]); c.lineTo(...p[1]); c.lineTo(...p[2]); c.closePath() }
    }
    for (const t of tools) { c.beginPath(); trace(t.shape, () => { a.x += t.x; a.y += t.y }); line(13, 8) }
    c.beginPath()
    if (hung) {
      hung.object.updateMatrixWorld(true); const inv = hung.object.matrixWorld.clone().invert(), scale = hung.object.scale.x
      hung.object.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.getAttribute('position')) trace(m.geometry, () => { a.applyMatrix4(m.matrixWorld).applyMatrix4(inv).multiplyScalar(scale); a.y += y }) })
    } else c.rect(px * 0.2, (0.42 - y / h) * py, px * 0.6, py * 0.16)
    line(23, 15)
    c.globalCompositeOperation = 'destination-out'
    // Chalk skips over the grain.
    for (let i = 0; i < 900; i++) { c.globalAlpha = 0.25 + noise(i) * 0.6; c.fillRect(noise(i * 1.3) * px, noise(i * 2.1) * py, 2 + noise(i * 3) * 16, 1 + noise(i * 4) * 1.4) }
    g.globalAlpha = 0.85; g.drawImage(layer, 0, 0)
  })
}
/** A stamped brass tag. */
export function tag(look: Look, key: string, lines: readonly [string, string], small?: string): Rect {
  return look.sheet.picture(`tag:${key}`, 384, 192, (g, w, h) => {
    const m = g.createLinearGradient(0, 0, w, h); m.addColorStop(0, '#a67c34'); m.addColorStop(0.45, '#d9b160'); m.addColorStop(1, '#8a642a'); g.fillStyle = m; g.fillRect(-2, -2, w + 4, h + 4)
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${i % 2 ? '60,38,12' : '255,226,150'},${noise(i) * 0.12})`; g.fillRect(noise(i * 2) * w, noise(i * 3) * h, 4 + noise(i * 5) * 60, 1) }
    g.strokeStyle = 'rgba(50,30,8,.75)'; g.lineWidth = 3; g.strokeRect(9, 9, w - 18, h - 18)
    const stamp = (t: string, x: number, y: number, size: number, align: 'left' | 'right' | 'center', fit: number) => {
      g.strokeStyle = 'rgba(255,232,170,.75)'; letters(g, t, x + 1.6, y + 1.8, { size, weight: 0.15, align, fit }); g.strokeStyle = '#2c1a07'; letters(g, t, x, y, { size, weight: 0.15, align, fit })
    }
    stamp(lines[0], w / 2, 78, 42, 'center', w - 50); stamp(lines[1], small ? 34 : w / 2, 158, 54, small ? 'left' : 'center', small ? 165 : w - 60)
    if (small) stamp(small, w - 34, 152, 27, 'right', 135)
  })
}

/** The lamp over the board shines on what hangs there too, whatever material it has. */
function lightHung(o: THREE.Object3D, at: THREE.Vector3, l: Lamp) {
  const c = new THREE.Color(l.color), tint = [c.r, c.g, c.b].map(x => x.toFixed(4)).join(', ')
  const own = new Map<THREE.Material, THREE.Material>()
  o.traverse(c => {
    const m = c as THREE.Mesh; if (!m.isMesh) return
    const swap = (old: THREE.Material) => {
      let n = own.get(old); if (n || !(old as THREE.MeshStandardMaterial).isMeshStandardMaterial) return n ?? old
      n = old.clone(); const before = old.onBeforeCompile, key = old.customProgramCacheKey(), place = { value: at }
      n.onBeforeCompile = function (shader, r) {
        before.call(this, shader, r); lampLit(shader, { power: l.power, tint }); shader.uniforms.lampAt = place
      }
      n.customProgramCacheKey = () => `hung${l.power}${tint}|${key}`; own.set(old, n); return n
    }
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material)
  })
}

export function createWall(ctx: Ctx, look: Look): Station & { missing: boolean } {
  let missing = false
  for (const spot of ctx.world.wallWeapons) {
    const root = anchor(spot, `wall:${spot.id}`), { w, h, y, gun } = WALL, s = ctx.weapons.stats[spot.weapon], hung = hang(ctx, spot.weapon)
    if (!hung) missing = true
    const z = wallAt(ctx.world, spot, 0, y), board = new Kit(), k = spot.id.length + spot.position.x
    // Six boards on two battens, painted years ago.
    for (let i = 0; i < 6; i++) board.box('wood', w - noise(k + i) * 0.02, h / 6 - 0.004, 0.02, { at: [(noise(k + i * 3) - 0.5) * 0.012, (i - 2.5) * h / 6, 0.034], plank: i * 2 + Math.floor(noise(k) * 9), color: 0x6f8a84, shade: 0.8 + noise(i + k) * 0.25, bevel: 0.003 })
    for (const s of [-1, 1]) { board.box('wood', 0.06, h + 0.02, 0.024, { at: [s * (w / 2 - 0.12), 0, 0.012] }); for (let i = 0; i < 6; i++) board.bolt(s * (w / 2 - 0.12), (i - 2.5) * h / 6, 0.044, 0.007) }
    // Six tools of the seven, in another order on every board. One of them somebody took and never brought back.
    const names = Object.keys(TOOLS).sort((a, b) => noise(k * 3.7 + a.length * 7 + a.charCodeAt(1)) - noise(k * 3.7 + b.length * 7 + b.charCodeAt(1))).slice(0, 6), out = Math.floor(noise(k * 5.1) * 6)
    const tools = names.map((n, i) => ({ kit: TOOLS[n](), x: [-0.57, -0.415, -0.255, 0.255, 0.415, 0.57][i] + jitter(k + i) * 0.012, y: WALL.nails + jitter(k * 2 + i) * 0.014 }))
    tools.forEach((t, i) => { if (i !== out) board.join(t.kit, { at: [t.x, t.y, 0.046], rot: [0, 0, jitter(k * 3 + i) * 0.05] }); board.add('steel', rod(0.0025, 0.036, 6), { at: [t.x, t.y, 0.06], rot: [Math.PI / 2 - 0.15, 0, 0] }) })
    board.add('decal', picture(w, h, chalk(look, spot.weapon, hung, gun, tools.map(t => ({ shape: t.kit.geometry(), x: t.x, y: t.y })), w, h)), { at: [0, 0, 0.0455] })
    board.box('sign', 0.28, 0.14, 0.003, { at: [0, WALL.tag, 0.047], color: 0x000000 }).add('sign', picture(0.28, 0.14, tag(look, spot.weapon, [s?.name ?? spot.weapon, String(s?.cost ?? 0)], s ? `AMMO ${s.ammoCost}` : undefined)), { at: [0, WALL.tag, 0.049] })
    for (const x of [-0.128, 0.128]) for (const e of [-0.058, 0.058]) board.bolt(x, WALL.tag + e, 0.0488, 0.004)
    // Two hooks under the weapon.
    const hw = hung ? hung.w : 0.7
    for (const x of [-hw * 0.24, hw * 0.24]) board.add('steel', pipe([[x, gun - 0.02, 0.04], [x, gun - 0.03, 0.1], [x, gun - 0.03, 0.13], [x, gun, 0.142]], 0.005, 6), {})
    // The lamp: a bent pipe and an enamel shade.
    board.add('steel', pipe([[0, h / 2 + 0.1, 0], [0, h / 2 + 0.17, 0.09], [0, h / 2 + 0.2, 0.2], [0, h / 2 + 0.17, 0.28]], 0.009, 8), {}).add('steel', lathe([[0, 0], [0.04, 0], [0.04, 0.012], [0, 0.012]], 14), { at: [0, h / 2 + 0.1, 0.0], rot: [Math.PI / 2, 0, 0] })
    board.add('paint', lathe([[0, 0.05], [0.022, 0.048], [0.03, 0.03], [0.1, -0.03], [0.104, -0.036]], 20), { at: [0, h / 2 + 0.135, 0.29], rot: [0.35, 0, 0], color: 0x35544d, rust: 0.2 }).add('paint', lathe([[0.104, -0.036], [0.098, -0.03], [0.028, 0.026], [0, 0.03]], 20), { at: [0, h / 2 + 0.135, 0.29], rot: [0.35, 0, 0], color: 0xe9e2cc, rust: 0.1 })
    board.add('glow', lathe([[0, -0.032], [0.016, -0.026], [0.022, -0.01], [0.012, 0.014], [0, 0.016]], 10), { at: [0, h / 2 + 0.13, 0.288], rot: [0.35, 0, 0], color: new THREE.Color(5, 3.4, 1.7) })
    const lamp = { at: [0, h / 2 + 0.1, 0.3] as const, color: 0xffbd73, power: 1.5 }, group = board.mesh(look, `wall:${spot.id}`, lamp); group.position.set(0, y, z); root.add(group)
    if (hung) { hung.object.position.set(0, y + gun + 0.02, z + 0.1); hung.object.rotation.z = 0.03; root.add(hung.object); lightHung(hung.object, new THREE.Vector3(...lamp.at).add(new THREE.Vector3(0, y, z)).applyMatrix4(root.matrixWorld), lamp) }
    show(look, root)
  }
  return { missing, reset() {}, step() {}, frame() {} }
}
