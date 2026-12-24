// What the dead carried: small things in a drop of sea water that hangs in the air until its time is up.
import * as THREE from 'three'
import type { Ctx, PickupId } from '../contract.ts'
import type { Bits } from './bits.ts'
import { spot } from './crane.ts'
import { clamp, Kit, lathe, noise, picture, pipe, smooth } from './build.ts'
import { letters } from './letters.ts'
import type { Look } from './materials.ts'
import type { Station } from './place.ts'

/** life is only for as long as an event does not say seconds. It blinks for the last part of it. */
export const PICKUPS = { most: 8, life: 30, blink: 7, height: 0.95, glow: { fullcrate: 0x6fe08a, deadcalm: 0x9fd8ff, doublescrip: 0xffc552, boards: 0xff8a4a } as Record<PickupId, number> }

/** Seen or not in a blink: slow at first, fast at the end. Pure. */
export const lit = (left: number) => left <= 0 ? false : left > PICKUPS.blink || Math.sin((PICKUPS.blink - left) * (4 + (PICKUPS.blink - left) * 1.7)) > -0.35

interface Drop { id: number; kind: PickupId; at: THREE.Vector3; left: number; age: number; group: THREE.Group; items: THREE.Group[]; shell: THREE.Mesh; halo: THREE.Sprite; used: boolean }
export interface Pickups extends Station { shown(): number[] }

function thing(look: Look, kind: PickupId): THREE.Group {
  const k = new Kit()
  if (kind === 'fullcrate') {
    k.box('wood', 0.17, 0.09, 0.11, { plank: 3, color: 0xa8c0a0 }); for (const s of [-1, 1]) k.box('steel', 0.012, 0.1, 0.12, { at: [s * 0.055, 0, 0] })
    for (let i = 0; i < 5; i++) k.add('brass', lathe([[0, 0], [0.009, 0], [0.009, 0.04], [0.006, 0.047], [0.006, 0.06], [0, 0.066]], 10), { at: [(i - 2) * 0.026, 0.045, 0] })
  } else if (kind === 'deadcalm') {
    // A ship's bell without its clapper.
    k.add('brass', lathe([[0, 0.085], [0.022, 0.083], [0.042, 0.066], [0.05, 0.02], [0.056, -0.03], [0.074, -0.056], [0.076, -0.064], [0.068, -0.062], [0.05, -0.03], [0.042, 0.03], [0, 0.07]], 24)).add('brass', pipe([[-0.02, 0.08, 0], [-0.018, 0.11, 0], [0.018, 0.11, 0], [0.02, 0.08, 0]], 0.006, 8))
  } else if (kind === 'doublescrip') {
    const face = look.sheet.picture('token', 160, 160, (g, w) => { g.fillStyle = '#b98a37'; g.fillRect(-2, -2, w + 4, w + 4); g.strokeStyle = '#3a240a'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, w / 2, 66, 0, 7); g.stroke(); letters(g, 'x2', w / 2, w / 2 + 24, { size: 48, weight: 0.18, align: 'center' }) })
    for (const [x, y, z, r] of [[-0.026, -0.012, 0.012, 0.2], [0.03, 0.014, -0.012, -0.25]] as const) { k.add('brass', lathe([[0, -0.006], [0.055, -0.006], [0.058, -0.003], [0.058, 0.003], [0.055, 0.006], [0, 0.006]], 28), { at: [x, y, z], rot: [Math.PI / 2, 0, r] }); k.add('sign', picture(0.084, 0.084, face), { at: [x, y, z + 0.0065], rot: [0, 0, r] }) }
  } else {
    for (let i = 0; i < 3; i++) k.box('wood', 0.2, 0.034, 0.013, { at: [0, (i - 1) * 0.03, (i % 2) * 0.014], rot: [0, 0, (i - 1) * 0.16], plank: i * 3 + 1, color: 0xe8d0b0 })
    k.rod('wood', 0.008, 0.17, { at: [0.0, 0.0, 0.035], rot: [0, 0, 0.7], seg: 8, color: 0xc09060 }).box('steel', 0.022, 0.07, 0.022, { at: [-0.052, 0.062, 0.035], rot: [0, 0, 0.7 + Math.PI / 2] })
  }
  return k.mesh(look.mats, `pickup:${kind}`)
}

export function createPickups(ctx: Ctx, look: Look, bits: Bits): Pickups {
  const kinds: PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards'], base = new Map(kinds.map(k => [k, thing(look, k)])), drops: Drop[] = []
  const ball = new THREE.IcosahedronGeometry(0.17, 4), up = new THREE.Vector3(0, 1.5, 0), time = { value: 0 }
  const shells = new Map(kinds.map(k => {
    // A skin of water: clear in the middle, bright at the rim, never still.
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time, tone: { value: new THREE.Color(PICKUPS.glow[k]) } },
      vertexShader: 'uniform float time; varying vec3 N; varying vec3 V; void main() { vec3 p = position; float w = sin(p.y * 21. + time * 3.1) * .035 + sin(p.x * 17. - time * 2.3 + p.z * 13.) * .035; p *= 1. + w; vec4 v = modelViewMatrix * vec4(p, 1.); N = normalMatrix * normalize(normal + vec3(cos(p.x * 17. - time * 2.3), cos(p.y * 21. + time * 3.1), cos(p.z * 13.)) * .12); V = -v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'uniform vec3 tone; varying vec3 N; varying vec3 V; void main() { vec3 n = normalize(N), v = normalize(V); float rim = pow(max(1. - abs(dot(n, v)), 0.), 2.6), top = pow(max(dot(reflect(-v, n), normalize(vec3(.3, .9, .35))), 0.), 34.); gl_FragColor = vec4(tone * (rim * 1.5 + .07) + vec3(top * 1.4), 1.); }',
    })
    m.name = 'stations:drop'; return [k, m]
  }))
  const halos = new Map(kinds.map(k => [k, new THREE.SpriteMaterial({ map: spot(), color: PICKUPS.glow[k], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 })]))
  // Each place in the pool has all four things in it from the start, so that a drop makes nothing new.
  for (let i = 0; i < PICKUPS.most; i++) {
    const group = new THREE.Group(), items = kinds.map(k => base.get(k)!.clone()), shell = new THREE.Mesh(ball, shells.get(kinds[0])!), halo = new THREE.Sprite(halos.get(kinds[0])!)
    group.name = 'pickup'; group.visible = false; shell.renderOrder = 3; halo.scale.setScalar(0.95); halo.renderOrder = 2; group.add(...items, shell, halo); ctx.scene.add(group)
    for (const item of items) ctx.world.light(item)
    drops.push({ id: -1, kind: 'fullcrate', at: new THREE.Vector3(), left: 0, age: 0, group, items, shell, halo, used: false })
  }
  function fill(d: Drop) { d.items.forEach((o, i) => { o.visible = kinds[i] === d.kind }); d.shell.material = shells.get(d.kind)!; d.halo.material = halos.get(d.kind)! }
  const free = (id: number) => { for (const d of drops) if (d.used && d.id === id) return d; return null }
  function end(d: Drop, splash: boolean) { if (splash) bits.burst('drop', 26, d.group.position, up, 1.3, d.at.y, 0.12); d.used = false; d.group.visible = false }
  ctx.bus.on('pickup:drop', e => {
    let d = free(e.id) ?? drops.find(x => !x.used); if (!d) { d = drops[0]; for (const x of drops) if (x.left < d.left) d = x }
    d.id = e.id; d.kind = e.pickup; d.at.copy(e.at); d.age = 0; d.left = e.seconds ?? PICKUPS.life; d.used = true; fill(d)
  })
  ctx.bus.on('pickup:take', e => { const d = free(e.id); if (d) end(d, true) })
  ctx.bus.on('pickup:gone', e => { const d = free(e.id); if (d) end(d, false) })
  return {
    shown: () => drops.filter(d => d.used).map(d => d.id),
    reset() { for (const d of drops) { d.used = false; d.group.visible = false } },
    step(dt) { for (const d of drops) if (d.used) { d.age += dt; d.left -= dt; if (d.left <= 0) end(d, false) } },
    frame(t) {
      time.value = t
      for (const d of drops) if (d.used) {
        const rise = smooth(d.age, 0, 0.5), k = clamp(d.left * 4)
        d.group.visible = lit(d.left); d.group.position.set(d.at.x, d.at.y + 0.25 + (PICKUPS.height - 0.25) * rise + Math.sin(t * 1.8 + noise(d.id) * 6) * 0.04 * rise, d.at.z); d.group.scale.setScalar((0.3 + 0.7 * rise) * k)
        for (const o of d.items) o.rotation.set(0.15, t * 1.5 + d.id, 0)
      }
    },
  }
}
