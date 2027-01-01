import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GLOW, GLOWS, SIDES, SWING, createGlows } from '../../src/world/glow.ts'
import { createGlowList } from '../../src/world/glows.ts'
import { DOORS, SIGNALS, ZONES } from '../../src/world/layout.ts'
import { OPENINGS } from '../../src/world/sight.ts'
import { createSignals, signalUniforms } from '../../src/world/signals.ts'
import type { Ctx } from '../../src/contract.ts'

const made = (fewerFlashes = false) => {
  const ctx = { now: 0, settings: { fewerFlashes }, camera: new THREE.PerspectiveCamera() } as unknown as Ctx & {
      now: number
    },
    shared = signalUniforms(),
    signals = createSignals(ctx, shared),
    glows = createGlowList(
      ctx,
      Array.from({ length: 4 }, () => new THREE.Vector3(1, 1, 1)),
      shared,
    )
  return {
    ctx: ctx as { now: number },
    shared,
    list: glows.list,
    frame(tide: number) {
      signals.frame(ctx.now, tide, 0)
      glows.frame()
    },
  }
}
/** How much light a wall one metre from the lamp in the direction (x, z) gets. */
const reaches = (g: ReturnType<typeof made>['list'][number], x: number, z: number) => {
  const b = g.beam!,
    d = new THREE.Vector3(x, -0.42, z).normalize().dot(b.dir)
  return THREE.MathUtils.smoothstep(d, Math.cos(b.outer), Math.cos(b.inner)) * g.power
}

describe('the coloured lamps', () => {
  it('fit in the shader, each with a name of its own, and all of them have their light on the building in the bake', () => {
    const { list } = made()
    expect(list.length).toBeLessThanOrEqual(GLOWS)
    expect(new Set(list.map(g => g.id)).size).toBe(list.length)
    expect(list.every(g => g.baked)).toBe(true)
    for (const z of ['packing', 'cold', 'boiler', 'slipway'])
      expect(
        list.some(g => g.zone === z),
        z,
      ).toBe(true)
  })
  it('never flash: each place gets the light of a lamp once in two seconds at most, and with fewer flashes nothing moves', () => {
    for (const calm of [false, true]) {
      const { ctx, list, frame } = made(calm),
        was = new Map<string, number>(),
        rises = new Map<string, number>()
      for (let i = 0; i <= 600; i++) {
        ctx.now = i / 60
        frame(1)
        for (const g of list)
          for (let a = 0; a < 8; a++) {
            const k = `${g.id} ${a}`,
              now =
                g.beam && g.id === 'tide'
                  ? reaches(g, Math.cos((a * Math.PI) / 4), Math.sin((a * Math.PI) / 4))
                  : g.power,
              low = was.get(k) ?? now
            if (now > low + 0.1) {
              rises.set(k, (rises.get(k) ?? 0) + 1)
              was.set(k, 2)
            } else if (low > 1) {
              if (now < 0.05) was.set(k, now)
            } else was.set(k, Math.min(low, now))
          }
      }
      expect(Math.max(0, ...rises.values())).toBeLessThanOrEqual(calm ? 0 : 5)
    }
  })
  it('are as weak with fewer flashes as they were when that was measured, less red, and themselves again without', () => {
    // tools/flashes.ts --fewer: at full strength the shutter had 58 % of a view with more than three red flashes in a second, and the quay 46 % with bright ones. 25 % is the limit.
    const { ctx, list, frame } = made(),
      settings = (ctx as unknown as Ctx).settings,
      sum = (c: THREE.Color) => c.r + c.g + c.b,
      full = list.map(g => g.color.clone())
    settings.fewerFlashes = true
    frame(1)
    // How much of its light each one had left when it was measured, and how much of that was red. Whoever raises one of these measures again.
    const measured: Record<string, [light: number, red: number]> = {
      tide: [0.339, 0.7],
      'tide-rest': [0.339, 0.7],
      amber: [0.408, 0.532],
      port: [0.102, 0.685],
      starboard: [0.159, 0.219],
      'fire-west': [0.376, 0.591],
      'fire-east': [0.376, 0.591],
    }
    expect(Object.keys(measured).sort()).toEqual(list.map(g => g.id).sort())
    list.forEach((g, i) => {
      const [light, red] = measured[g.id]!
      expect(sum(g.color) / sum(full[i]!), g.id).toBeLessThan(light + 0.002)
      expect(g.color.r / sum(g.color), g.id).toBeLessThan(red + 0.002)
    })
    settings.fewerFlashes = false
    frame(1)
    list.forEach((g, i) => expect(g.color.equals(full[i]!), g.id).toBe(true))
  })
  it('find in the sheet what the camera drew there', () => {
    // The lines of the shader that choose a square and a place in it, as they stand there.
    const lines = GLOW.match(/if \(a\.x >= a\.y[\s\S]*?5\.0; }/)![0],
      pick = new Function(
        'v',
        `let uv,side;const vec2=(x,y)=>({x,y,d(k){return{x:x/k,y:y/k}}}),a={x:Math.abs(v.x),y:Math.abs(v.y),z:Math.abs(v.z)},s={x:v.x<0?-1:1,y:v.y<0?-1:1,z:v.z<0?-1:1};${lines.replace(/(vec2\([^;]*\)) \/ (a\.[xyz]);/g, '$1.d($2);')}return{uv,side}`,
      ) as (v: THREE.Vector3) => { uv: { x: number; y: number }; side: number }
    const eye = new THREE.PerspectiveCamera(90, 1, 0.1, 60),
      v = new THREE.Vector3(),
      p = new THREE.Vector3()
    for (let i = 0; i < 400; i++) {
      v.set(Math.sin(i * 1.7), Math.sin(i * 2.9 + 1), Math.sin(i * 4.3 + 2))
      if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 0.05) continue
      const { uv, side } = pick(v),
        [f, up] = SIDES[side]!
      eye.position.set(0, 0, 0)
      eye.up.copy(up)
      eye.lookAt(f)
      eye.updateMatrixWorld(true)
      p.copy(v).project(eye)
      expect(v.dot(f)).toBeGreaterThan(0)
      expect(p.x).toBeCloseTo(uv.x, 5)
      expect(p.y).toBeCloseTo(uv.y, 5)
    }
  })
  it('stand in their own room, clear of the walls, so that what the room throws back of them stays in it', () => {
    for (const g of made().list) {
      const [x0, x1, z0, z1] = ZONES.find(z => z.id === g.zone)!.rects[0]!,
        { x, z } = g.position
      expect(Math.min(x - x0, x1 - x, z - z0, z1 - z), g.id).toBeGreaterThan(0.5)
    }
  })
  it('go with the flame of a lantern that swings, while their squares stay where they were drawn', () => {
    const { ctx, shared, list, frame } = made(),
      port = list.find(g => g.id === 'port')!,
      flame = (shared.wLanternAt!.value as THREE.Vector3[])[0]!
    let most = 0
    for (let i = 0; i < 600; i++) {
      ctx.now = i / 60
      frame(1)
      expect(port.position.distanceTo(flame)).toBeLessThan(1e-6)
      most = Math.max(most, port.position.distanceTo(new THREE.Vector3(...SIGNALS.red.at)))
    }
    expect(most).toBeGreaterThan(0.05)
    expect(most).toBeLessThan(SWING)
    createGlows(list, shared)
    const from = (shared.gFrom!.value as THREE.Vector3[])[list.indexOf(port)]!,
      before = from.clone()
    ctx.now += 1.3
    frame(1)
    expect(from).toEqual(before)
  })
  it('look anew only where a door can be seen that has moved, and leave nothing out that their light reaches', () => {
    const { list, shared } = made(),
      glows = createGlows(list, shared),
      drawn: { at: THREE.Vector3; sees: THREE.Matrix4 }[] = [],
      none = () => ({ what: new THREE.Group(), done() {} })
    const card = {
      getRenderTarget: () => null,
      getActiveCubeFace: () => 0,
      getActiveMipmapLevel: () => 0,
      getClearAlpha: () => 1,
      getClearColor() {},
      setClearColor() {},
      setRenderTarget() {},
      clear() {},
      autoClear: true,
      toneMapping: 0,
      shadowMap: { enabled: true },
      render(_: unknown, eye: THREE.PerspectiveCamera) {
        drawn.push({
          at: eye.position.clone(),
          sees: new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse),
        })
      },
    } as unknown as THREE.WebGLRenderer
    glows.draw(card, Infinity, none)
    expect(drawn.length).toBe(list.length * 6)
    expect(glows.renew()).toBe(list.length * 6)
    glows.draw(card, Infinity, none)
    const from = shared.gFrom!.value as THREE.Vector3[],
      v = new THREE.Vector4(),
      many: Record<string, number> = {}
    for (const d of DOORS) {
      const box = OPENINGS.find(o => o.door === d.id)!.box,
        low = box.slice(0, 3),
        high = box.slice(3)
      drawn.length = 0
      const n = (many[d.id] = glows.renew(box))
      expect(glows.renew(box)).toBe(n)
      glows.draw(card, Infinity, none)
      expect(drawn.length).toBe(n)
      // Every point of the opening that the light of a lamp gets to is in a square that was drawn.
      list.forEach((g, i) => {
        for (let k = 0; k < 9 ** 3; k++) {
          const p = [k % 9, Math.floor(k / 9) % 9, Math.floor(k / 81)].map(
            (s, c) => low[c]! + ((high[c]! - low[c]!) * s) / 8,
          )
          if (from[i]!.distanceTo(new THREE.Vector3(...p)) > g.reach) continue
          expect(
            drawn.some(q => {
              if (!q.at.equals(from[i]!)) return false
              v.set(p[0]!, p[1]!, p[2]!, 1).applyMatrix4(q.sees)
              return (
                v.w > 0 && Math.abs(v.x) <= v.w * 1.000001 && Math.abs(v.y) <= v.w * 1.000001 && Math.abs(v.z) <= v.w
              )
            }),
            `${g.id} and ${d.id}`,
          ).toBe(true)
        }
      })
    }
    expect(many['boiler-shutter']).toBe(0)
    expect(Math.max(...Object.values(many))).toBeLessThanOrEqual(9)
  })
  it('stand where the bake has them, as strong as there, and light only what moves', () => {
    const { list } = made()
    for (const [id, s] of [
      ['tide', SIGNALS.tide],
      ['port', SIGNALS.red],
      ['starboard', SIGNALS.green],
    ] as const) {
      const g = list.find(q => q.id === id)!
      expect(g.position.toArray()).toEqual([...s.at])
      expect(g.color.r + g.color.g + g.color.b).toBeCloseTo(
        (s.color.reduce((a, b) => a + b, 0) * s.power) / (4 * Math.PI),
        6,
      )
    }
    const shade = readFileSync('src/world/shade.ts', 'utf8'),
      at = shade.indexOf('+ glowLights')
    expect(shade.split('+ glowLights').length).toBe(2)
    expect(shade.slice(shade.lastIndexOf('\nexport function', at), at)).toContain('lightMaterial')
  })
})
