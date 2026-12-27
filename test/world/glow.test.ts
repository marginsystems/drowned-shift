import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { GLOW, GLOWS, SIDES } from '../../src/world/glow.ts'
import { createGlowList } from '../../src/world/glows.ts'
import { ZONES } from '../../src/world/layout.ts'

const made = (fewerFlashes = false) => { const ctx = { now: 0, settings: { fewerFlashes } } as unknown as Ctx & { now: number }; return { ctx: ctx as { now: number }, ...createGlowList(ctx, Array.from({ length: 4 }, () => new THREE.Vector3(1, 1, 1))) } }
/** How much light a wall one metre from the lamp in the direction (x, z) gets. */
const reaches = (g: ReturnType<typeof made>['list'][number], x: number, z: number) => { const b = g.beam!, d = new THREE.Vector3(x, -0.42, z).normalize().dot(b.dir); return THREE.MathUtils.smoothstep(d, Math.cos(b.outer), Math.cos(b.inner)) * g.power }

describe('the coloured lamps', () => {
  it('fit in the shader, each with a name of its own, those that the bake has last', () => {
    const { list } = made()
    expect(list.length).toBeLessThanOrEqual(GLOWS); expect(new Set(list.map(g => g.id)).size).toBe(list.length)
    const first = list.findIndex(g => g.baked); if (first >= 0) expect(list.slice(first).every(g => g.baked)).toBe(true)
    for (const z of ['packing', 'cold', 'boiler', 'slipway']) expect(list.some(g => g.zone === z), z).toBe(true)
  })
  it('never flash: each place gets the light of a lamp once in two seconds at most, and with fewer flashes nothing moves', () => {
    for (const calm of [false, true]) {
      const { ctx, list, frame } = made(calm), was = new Map<string, number>(), rises = new Map<string, number>()
      for (let i = 0; i <= 600; i++) {
        ctx.now = i / 60; frame(1)
        for (const g of list) for (let a = 0; a < 8; a++) {
          const k = `${g.id} ${a}`, now = g.beam && g.id === 'tide' ? reaches(g, Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4)) : g.power, low = was.get(k) ?? now
          if (now > low + 0.1) { rises.set(k, (rises.get(k) ?? 0) + 1); was.set(k, 2) } else if (low > 1) { if (now < 0.05) was.set(k, now) } else was.set(k, Math.min(low, now))
        }
      }
      expect(Math.max(0, ...rises.values())).toBeLessThanOrEqual(calm ? 0 : 5)
    }
  })
  it('are as weak with fewer flashes as they were when that was measured, less red, and themselves again without', () => {
    // tools/flashes.mjs --fewer: at full strength the shutter had 58 % of a view with more than three red flashes in a second, and the quay 46 % with bright ones. 25 % is the limit.
    const { ctx, list, frame } = made(), settings = (ctx as unknown as Ctx).settings, sum = (c: THREE.Color) => c.r + c.g + c.b, full = list.map(g => g.color.clone())
    settings.fewerFlashes = true; frame(1)
    // How much of its light each one had left when it was measured, and how much of that was red. Whoever raises one of these measures again.
    const measured: Record<string, [light: number, red: number]> = { tide: [0.336, 0.7], amber: [0.398, 0.532], port: [0.102, 0.683], starboard: [0.159, 0.219], 'fire-west': [0.376, 0.591], 'fire-east': [0.376, 0.591] }
    expect(Object.keys(measured).sort()).toEqual(list.map(g => g.id).sort())
    list.forEach((g, i) => { const [light, red] = measured[g.id]!; expect(sum(g.color) / sum(full[i]!), g.id).toBeLessThan(light + 0.002); expect(g.color.r / sum(g.color), g.id).toBeLessThan(red + 0.002) })
    settings.fewerFlashes = false; frame(1); list.forEach((g, i) => expect(g.color.equals(full[i]!), g.id).toBe(true))
  })
  it('find in the sheet what the camera drew there', () => {
    // The lines of the shader that choose a square and a place in it, as they stand there.
    const lines = GLOW.match(/if \(a\.x >= a\.y[\s\S]*?5\.0; }/)![0], pick = new Function('v', `let uv,side;const vec2=(x,y)=>({x,y,d(k){return{x:x/k,y:y/k}}}),a={x:Math.abs(v.x),y:Math.abs(v.y),z:Math.abs(v.z)},s={x:v.x<0?-1:1,y:v.y<0?-1:1,z:v.z<0?-1:1};${lines.replace(/(vec2\([^;]*\)) \/ (a\.[xyz]);/g, '$1.d($2);')}return{uv,side}`) as (v: THREE.Vector3) => { uv: { x: number; y: number }; side: number }
    const eye = new THREE.PerspectiveCamera(90, 1, 0.1, 60), v = new THREE.Vector3(), p = new THREE.Vector3()
    for (let i = 0; i < 400; i++) {
      v.set(Math.sin(i * 1.7), Math.sin(i * 2.9 + 1), Math.sin(i * 4.3 + 2)); if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 0.05) continue
      const { uv, side } = pick(v), [f, up] = SIDES[side]!
      eye.position.set(0, 0, 0); eye.up.copy(up); eye.lookAt(f); eye.updateMatrixWorld(true); p.copy(v).project(eye)
      expect(v.dot(f)).toBeGreaterThan(0); expect(p.x).toBeCloseTo(uv.x, 5); expect(p.y).toBeCloseTo(uv.y, 5)
    }
  })
  it('stand in their own room, clear of the walls, so that what the room throws back of them stays in it', () => {
    for (const g of made().list) { const [x0, x1, z0, z1] = ZONES.find(z => z.id === g.zone)!.rects[0]!, { x, z } = g.position; expect(Math.min(x - x0, x1 - x, z - z0, z1 - z), g.id).toBeGreaterThan(0.5) }
  })
  it('light the building and what moves by the same lines', () => {
    const shade = readFileSync('src/world/shade.ts', 'utf8'); expect(shade.match(/glowLights\(/g)!.length).toBe(2)
  })
})
