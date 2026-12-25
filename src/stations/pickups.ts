// What the dead carried: small things in a drop of sea water that hangs in the air, sinks when its time runs out, and bursts when
// somebody walks into it. What is in it then goes to the hands.
import * as THREE from 'three'
import type { Ctx, PickupId } from '../contract.ts'
import type { Bits } from './bits.ts'
import { spot } from './crane.ts'
import { clamp, from, Kit, lathe, mix, noise, picture, pipe, smooth, type Geo, type Lamp } from './build.ts'
import { letters } from './letters.ts'
import type { Look, Rect } from './materials.ts'
import { eyes, type Station } from './place.ts'

/** life is only for as long as an event does not say seconds. For the last `end` seconds of it the drop sinks from `height` to `low`. A taken one is gone after `take`. */
export const PICKUPS = { most: 8, life: 30, end: 7, height: 0.95, low: 0.3, take: 0.32, glow: { fullcrate: 0x6fe08a, deadcalm: 0x9fd8ff, doublescrip: 0xffc552, boards: 0xff8a4a } as Record<PickupId, number> }

/** How much of its light a drop still has, 0 to 1. At the end it swells and fades, a little faster all the time but never twice a second, and never goes out. With calm it only fades. Pure. */
export function light(left: number, calm: boolean): number {
  const x = clamp(PICKUPS.end - left, 0, PICKUPS.end)
  return calm ? 1 - 0.5 * smooth(x, 0, PICKUPS.end) : 1 - 0.32 * (1 - Math.cos(2 * Math.PI * x * (0.6 + 0.08 * x)))
}
/** It hangs in the light of the drop round it, and so its face is lit from the front wherever it is. */
const LAMP: Lamp = { at: [0.14, 0.24, 0.34], color: 0xfff1de, power: 1.6 }

/** How much larger than life they are, to fill the drop. */
const THING = 1.4

interface Drop { id: number; kind: PickupId; at: THREE.Vector3; left: number; age: number; group: THREE.Group; items: THREE.Object3D[]; shell: THREE.Mesh; halo: THREE.Sprite; pool: THREE.Mesh; tone: THREE.Color; /** The gloss on its skin, 0 to 1. */ wet: { value: number }; used: boolean; /** Seconds since it was taken, less than 0 while it was not. */ taken: number; from: THREE.Vector3 }
export interface Pickups extends Station { shown(): number[] }

/** A round part of the sheet with signs, that faces +z. */
function round(r: number, at: Rect): Geo { const g = from(new THREE.CircleGeometry(r, 28)); g.uv = g.uv.map((x, i) => i % 2 ? mix(at.v0, at.v1, x) : mix(at.u0, at.u1, x)); return g }
/** Light on the floor: no bright middle, and no edge. */
function pale(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture()
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (let i = 0; i <= 12; i++) r.addColorStop(i / 12, `rgba(255,255,255,${(0.5 * (1 - smooth(i / 12)) ** 1.6).toFixed(4)})`)
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c)
}

/** One for each place in the pool, all of the same shape. */
function things(look: Look, kind: PickupId): THREE.Object3D[] {
  const k = new Kit()
  if (kind === 'fullcrate') {
    k.box('wood', 0.17, 0.09, 0.11, { plank: 3, color: 0xa8c0a0 }); for (const s of [-1, 1]) k.box('steel', 0.012, 0.1, 0.12, { at: [s * 0.055, 0, 0] })
    for (let i = 0; i < 5; i++) k.add('brass', lathe([[0, 0], [0.009, 0], [0.009, 0.04], [0.006, 0.047], [0.006, 0.06], [0, 0.066]], 10), { at: [(i - 2) * 0.026, 0.045, 0] })
  } else if (kind === 'deadcalm') {
    // A ship's bell without its clapper.
    k.add('brass', lathe([[0, 0.085], [0.022, 0.083], [0.042, 0.066], [0.05, 0.02], [0.056, -0.03], [0.074, -0.056], [0.076, -0.064], [0.068, -0.062], [0.05, -0.03], [0.042, 0.03], [0, 0.07]], 24)).add('brass', pipe([[-0.02, 0.08, 0], [-0.018, 0.11, 0], [0.018, 0.11, 0], [0.02, 0.08, 0]], 0.006, 8))
  } else if (kind === 'doublescrip') {
    const face = look.sheet.picture('token', 160, 160, (g, w) => { g.fillStyle = '#b98a37'; g.fillRect(-2, -2, w + 4, w + 4); g.strokeStyle = '#3a240a'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, w / 2, 66, 0, 7); g.stroke(); letters(g, 'x2', w / 2, w / 2 + 24, { size: 48, weight: 0.18, align: 'center' }) })
    // One in front of the other, both with their face to the player.
    for (const [x, y, z, r] of [[0.028, 0.026, -0.014, 0.3], [-0.022, -0.014, 0.008, -0.12]] as const) k.add('brass', lathe([[0, -0.006], [0.055, -0.006], [0.058, -0.003], [0.058, 0.003], [0.055, 0.006], [0, 0.006]], 28), { at: [x, y, z], rot: [Math.PI / 2, 0, 0] }).add('sign', round(0.0545, face), { at: [x, y, z + 0.0066], rot: [0, 0, r] })
  } else {
    for (let i = 0; i < 3; i++) k.box('wood', 0.2, 0.034, 0.013, { at: [0, (i - 1) * 0.03, (i % 2) * 0.014], rot: [0, 0, (i - 1) * 0.16], plank: i * 3 + 1, color: 0xe8d0b0 })
    k.rod('wood', 0.008, 0.17, { at: [0.0, 0.0, 0.035], rot: [0, 0, 0.7], seg: 8, color: 0xc09060 }).box('steel', 0.022, 0.07, 0.022, { at: [-0.052, 0.062, 0.035], rot: [0, 0, 0.7 + Math.PI / 2] })
  }
  return k.meshes(look, `pickup:${kind}`, PICKUPS.most, LAMP)
}

export function createPickups(ctx: Ctx, look: Look, bits: Bits): Pickups {
  const kinds: PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards'], base = kinds.map(k => things(look, k)), drops: Drop[] = []
  const ball = new THREE.IcosahedronGeometry(0.17, 4), flat = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), up = new THREE.Vector3(0, 1.5, 0), eye = new THREE.Vector3(), ahead = new THREE.Vector3(), turn = new THREE.Quaternion(), time = { value: 0 }
  // Every place in the pool has a skin and a light of its own, because each fades for itself. The programs are shared.
  const skin = (tone: THREE.Color, wet: { value: number }) => {
    // A skin of water: clear in the middle, bright at the rim, never still.
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time, wet, tone: { value: tone } },
      vertexShader: 'uniform float time; varying vec3 N; varying vec3 V; void main() { vec3 p = position; float w = sin(p.y * 21. + time * 3.1) * .035 + sin(p.x * 17. - time * 2.3 + p.z * 13.) * .035; p *= 1. + w; vec4 v = modelViewMatrix * vec4(p, 1.); N = normalMatrix * normalize(normal + vec3(cos(p.x * 17. - time * 2.3), cos(p.y * 21. + time * 3.1), cos(p.z * 13.)) * .12); V = -v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'uniform vec3 tone; uniform float wet; varying vec3 N; varying vec3 V; void main() { vec3 n = normalize(N), v = normalize(V); float rim = pow(max(1. - abs(dot(n, v)), 0.), 2.6), top = pow(max(dot(reflect(-v, n), normalize(vec3(.3, .9, .35))), 0.), 34.); gl_FragColor = vec4(tone * (rim * 1.5 + .07) + vec3(top * 1.4 * wet), 1.); }',
    })
    m.name = 'stations:drop'; return m
  }
  const floor = pale(), glow = { map: spot(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }
  // Each place in the pool has all four things in it from the start, so that a drop makes nothing new.
  for (let i = 0; i < PICKUPS.most; i++) {
    const group = new THREE.Group(), items = base.map(b => b[i]), tone = new THREE.Color(), wet = { value: 1 }, shell = new THREE.Mesh(ball, skin(tone, wet)), halo = new THREE.Sprite(new THREE.SpriteMaterial(glow)), pool = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ ...glow, map: floor }))
    group.name = 'pickup'; group.visible = false; shell.renderOrder = 3; halo.scale.setScalar(0.95); halo.renderOrder = 2; group.add(...items, shell, halo)
    pool.name = 'pickup-pool'; pool.visible = false; pool.renderOrder = 1; look.root.add(group, pool)
    drops.push({ id: -1, kind: 'fullcrate', at: new THREE.Vector3(), left: 0, age: 0, group, items, shell, halo, pool, tone, wet, used: false, taken: -1, from: new THREE.Vector3() })
  }
  const free = (id: number) => { for (const d of drops) if (d.used && d.id === id) return d; return null }
  const clear = (d: Drop) => { d.used = d.group.visible = d.pool.visible = false; d.taken = -1 }
  /** Its time is up: what is left of it falls on the floor. */
  function lost(d: Drop) { bits.burst('drop', 10, d.group.position, up, 0.8, d.at.y, 0.08); clear(d) }
  ctx.bus.on('pickup:drop', e => {
    let d = free(e.id) ?? drops.find(x => !x.used && x.taken < 0) ?? drops.find(x => !x.used); if (!d) { d = drops[0]; for (const x of drops) if (x.left < d.left) d = x }
    d.id = e.id; d.kind = e.pickup; d.at.copy(e.at); d.age = 0; d.left = e.seconds ?? PICKUPS.life; d.used = true; d.taken = -1; d.group.position.copy(d.at).y += 0.25
    d.items.forEach((o, i) => { o.visible = kinds[i] === d.kind; o.position.set(0, 0, 0) })
  })
  ctx.bus.on('pickup:take', e => { const d = free(e.id); if (!d) return; d.used = false; d.taken = 0; d.from.copy(d.group.position); bits.burst('drop', 26, d.from, up, 1.3, d.at.y, 0.12) })
  ctx.bus.on('pickup:gone', e => { const d = free(e.id); if (d) lost(d) })

  /** What is left of a drop after it was taken, p from 0 to 1: its water flies apart, and the thing goes to the hands. */
  function give(d: Drop, p: number) {
    const go = clamp(p) ** 1.6, out = smooth(p, 0, 0.75)
    d.group.position.copy(d.from); d.shell.scale.setScalar(1 + 1.3 * out)
    // In front of the eye and under it, which is out of the picture.
    eyes(ctx, eye, turn); eye.add(ahead.set(0, 0, -0.35).applyQuaternion(turn)); eye.y -= 0.6; eye.sub(d.from)
    for (const o of d.items) o.position.set(eye.x * go, eye.y * go + 0.35 * Math.sin(Math.PI * Math.min(1, p * 1.15)) * (1 - p), eye.z * go)
    d.wet.value = 1 - out; return (1 - out) * 0.8
  }
  return {
    shown: () => drops.filter(d => d.used).map(d => d.id),
    reset() { for (const d of drops) clear(d) },
    step(dt) { for (const d of drops) if (d.used) { d.age += dt; d.left -= dt; if (d.left <= 0) lost(d) } else if (d.taken >= 0 && (d.taken += dt) >= PICKUPS.take) clear(d) },
    frame(t) {
      time.value = t; const late = ctx.now - t, calm = !!ctx.settings.fewerFlashes
      for (const d of drops) if (d.used || d.taken >= 0) {
        const rise = smooth(d.age - late, 0, 0.5), left = d.left + late
        let bright: number
        if (d.taken >= 0) bright = give(d, clamp((d.taken - late) / PICKUPS.take))
        else {
          const high = mix(PICKUPS.low, PICKUPS.height, smooth(left, 0, PICKUPS.end))
          d.group.position.set(d.at.x, d.at.y + 0.25 + (high - 0.25) * rise + Math.sin(t * 1.8 + noise(d.id) * 6) * 0.04 * rise, d.at.z); d.shell.scale.setScalar(1); d.wet.value = 1
          bright = light(left, calm) * rise
        }
        d.group.visible = d.pool.visible = true; d.group.scale.setScalar((0.3 + 0.7 * rise) * (d.taken >= 0 ? 1 : 0.75 + 0.25 * smooth(left, 0, PICKUPS.end)))
        // The thing looks at the player, and sways.
        const { x, y, z } = d.group.position, c = ctx.camera.position, yaw = Math.atan2(c.x - x, c.z - z) + Math.sin(t * 1.3 + d.id) * 0.38, tip = clamp(Math.atan2(c.y - y, Math.hypot(c.x - x, c.z - z)), -0.5, 0.5)
        for (const o of d.items) { o.rotation.set(-tip * 0.8, yaw, Math.sin(t * 0.9 + d.id * 2) * 0.09, 'YXZ'); o.scale.setScalar(THING) }
        d.tone.setHex(PICKUPS.glow[d.kind]); d.halo.material.color.copy(d.tone); (d.pool.material as THREE.MeshBasicMaterial).color.copy(d.tone); d.tone.multiplyScalar(bright)
        // The nearer it hangs to the floor, the smaller and stronger is its pool.
        d.halo.material.opacity = 0.36 * bright; const near = clamp((y - d.at.y) / PICKUPS.height, 0.3, 1.2); (d.pool.material as THREE.MeshBasicMaterial).opacity = 0.13 * bright / Math.sqrt(near)
        d.pool.position.set(d.at.x, d.at.y + 0.014, d.at.z); d.pool.scale.setScalar(0.45 + 0.55 * near)
      }
    },
  }
}
