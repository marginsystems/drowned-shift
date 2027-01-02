import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { SHOTS, WATER } from '../../src/world/layout.ts'
import { coast, offshore } from '../../src/world/coast.ts'
import { below, createPlates, shotAt, type PlateShot } from '../../src/world/plates.ts'
import { createBus } from '../../src/core/bus.ts'
import INFO from '../../src/world/plates.json'

const shots = INFO.shots as PlateShot[],
  v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]),
  file = (name: string) => new URL(`../../public/world/${name}`, import.meta.url)
const middle = (id: string) => {
  const s = SHOTS.find(q => q.id === id)!
  return v(s.from).lerp(v(s.to), 0.5)
}

describe('the painted pictures of the opening', () => {
  it('are painted for the ways that the camera takes', () => {
    expect(shots.map(s => s.id)).toEqual(['sea', 'windows'])
    for (const s of shots) {
      const way = SHOTS.find(q => q.id === s.id)!,
        eye = middle(s.id)
      expect(eye.distanceTo(v(s.eye))).toBeLessThan(0.001)
      expect(v(way.look).sub(eye).normalize().dot(v(s.ahead))).toBeGreaterThan(0.99999)
      expect(Math.abs(v(s.right).cross(v(s.up)).dot(v(s.ahead)) + 1)).toBeLessThan(0.0001)
    }
  })
  it('go as far as the widest window and the tallest phone look', () => {
    for (const s of shots) {
      const way = SHOTS.find(q => q.id === s.id)!,
        tall = Math.tan((way.fov * Math.PI) / 360),
        far = s.layers[0]
      expect(Math.max(...s.layers.map(l => l.across[1]))).toBeGreaterThan((tall * 21) / 9)
      expect(Math.min(...s.layers.map(l => l.across[0]))).toBeLessThan((-tall * 21) / 9)
      if (way.tall) {
        const k = Math.tan((way.tall * Math.PI) / 360)
        expect(far.up[1]).toBeGreaterThan(k)
        expect(Math.min(...s.layers.map(l => l.up[0]))).toBeLessThan(-k)
      }
    }
  })
  it('use a full 4K panorama with the bright part of the clouds aligned to the moon', () => {
    const sky = readFileSync(file('open-sky.webp'))
    expect(sky.toString('ascii', 8, 16)).toBe('WEBPVP8 ')
    expect([sky.readUInt16LE(26) & 0x3fff, sky.readUInt16LE(28) & 0x3fff]).toEqual([4096, 2048])
    expect(INFO.sky).toEqual({ az: [-180, 180], el: [-90, 90], width: 4096 })
    for (const s of shots) {
      const moon = v(s.moon)
      expect(moon.length()).toBeCloseTo(1, 5)
      expect(THREE.MathUtils.radToDeg(Math.asin(moon.y))).toBeCloseTo(15.5, 3)
    }
  })
  it('keeps the whole 4K gameplay sky in the progressive JPEG', () => {
    const sky = readFileSync(file('sky.jpg')),
      frame = sky.indexOf(Buffer.from([0xff, 0xc2]))
    expect(frame).toBeGreaterThan(0)
    expect([sky.readUInt16BE(frame + 7), sky.readUInt16BE(frame + 5)]).toEqual([4096, 2048])
  })
  it('are all there, no older ones are left, and together they are at most 1.2 MB', () => {
    const files = [
      'open-sky.webp',
      ...shots.flatMap(s => [`open-${s.id}-net.webp`, `open-${s.id}-stroke.webp`, ...s.layers.map(l => l.file)]),
    ]
    for (const f of files) expect(existsSync(file(f)), f).toBe(true)
    expect(files.reduce((n, f) => n + statSync(file(f)).size, 0)).toBeLessThan(1.2e6)
    expect(
      readdirSync(file(''))
        .filter(f => f.startsWith('open-'))
        .sort(),
    ).toEqual([...files].sort())
    for (const s of shots) {
      const b = readFileSync(file(`open-${s.id}-net.webp`))
      expect(b.toString('latin1', 12, 16)).toBe('VP8L')
    }
  })
})

describe('waves around the cannery', () => {
  it('break on the outlying rocks, jetty piles and both arms of the slip, leaving room in the channel', () => {
    expect(offshore(-12.6, -24)).toBe(0)
    expect(offshore(18.4, -27)).toBe(0)
    for (const x of [6.2, 13.8]) {
      expect(offshore(x, -24)).toBe(0)
      expect(offshore(x, -26)).toBeCloseTo(1)
    }
    expect(offshore(10, -22)).toBeGreaterThan(3)
    expect(offshore(10, -40)).toBeGreaterThan(4)
  })
  it('keep the detailed grid under both shots with a clear run out to the horizon', () => {
    const g = coast(),
      p = g.getAttribute('position')
    expect(g.getIndex()?.array).toBeInstanceOf(Uint16Array)
    const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute)
    expect(box.min.x).toBeLessThan(-400)
    expect(box.max.x).toBeGreaterThan(400)
    expect(box.min.z).toBeLessThan(-400)
    expect(box.max.z).toBeGreaterThan(400)
    for (const [x, z] of [
      [-12.6, -24],
      [12, -37],
      [18.4, -27],
      [31, -41],
    ] as const) {
      let nearest = Infinity
      for (let i = 0; i < p.count; i++) nearest = Math.min(nearest, Math.hypot(p.getX(i) - x, p.getZ(i) - z))
      expect(nearest).toBeLessThan(0.3)
    }
  })
})

describe('where the camera is', () => {
  it('knows the shot anywhere on its way, and nowhere else', () => {
    for (const s of SHOTS) for (const k of [0, 0.3, 1]) expect(shotAt(v(s.from).lerp(v(s.to), k))).toBe(s.id)
    expect(shotAt(middle('sea').add(v([0, 0.2, 0])))).toBe('')
    expect(shotAt(v([0, 1.65, 0]))).toBe('')
  })
  it('sees in the water what stands over it, on its head', () => {
    const eye = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 300),
      under = new THREE.PerspectiveCamera()
    eye.position.set(3, 2, -60)
    eye.lookAt(0, 6, 0)
    eye.updateMatrixWorld()
    below(eye, under, WATER.calm)
    const p = v([1, 5, -17]),
      q = v([1, 2 * WATER.calm - 5, -17])
    p.applyMatrix4(under.matrixWorldInverse).applyMatrix4(under.projectionMatrix)
    q.applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix)
    expect(p.x * 1.15).toBeCloseTo(q.x, 5)
    expect(p.y * 1.4 - 0.9).toBeCloseTo(q.y, 5)
    expect(p.z).toBeCloseTo(q.z, 5)
  })
})

describe('on the graphics card', () => {
  const global = globalThis as Record<string, unknown>,
    was = global.createImageBitmap
  let asked: { resizeWidth?: number }[] = []
  beforeEach(() => {
    asked = []
    global.createImageBitmap = (_b: Blob, o: { resizeWidth?: number }) => {
      asked.push(o)
      return Promise.resolve({ width: 4, height: 4, close() {} })
    }
  })
  afterEach(() => {
    global.createImageBitmap = was
  })
  const FILES = 1 + shots.reduce((n, s) => n + 2 + s.layers.length, 0)
  const world = async (quality: 'high' | 'low' = 'high') => {
    const bus = createBus(),
      camera = new THREE.PerspectiveCamera(42, 16 / 9),
      drawn: string[] = []
    let sent = 0
    const renderer = {
      initTexture() {
        sent++
      },
      getRenderTarget: () => null,
      getActiveCubeFace: () => 0,
      getActiveMipmapLevel: () => 0,
      getDrawingBufferSize: (s: THREE.Vector2) => s.set(1600, 900),
      setRenderTarget() {},
      clear() {},
      render(g: THREE.Group) {
        drawn.push(
          g.children
            .filter(o => o.visible)
            .map(o => o.name)
            .join(' ')
            .trim(),
        )
      },
    }
    const ctx = {
        bus,
        camera,
        renderer,
        quality,
        now: 0,
        fx: { shot: null as unknown },
        assets: { binary: () => Promise.resolve(new ArrayBuffer(8)) },
      },
      plates = await createPlates(ctx as unknown as Ctx, {
        wFlash: { value: 0 },
        wTime: { value: 0 },
        wGrain: { value: null },
      })
    const go = (at: THREE.Vector3) => {
      camera.position.copy(at)
      camera.updateMatrixWorld()
    }
    return { ctx, bus, plates, go, drawn, sent: () => sent }
  }
  const settle = async () => {
    for (let i = 0; i < FILES * 4 + 8; i++) await new Promise(r => setTimeout(r))
  }
  it('shows each in its own shot, with its image in the water, and none in the hall', async () => {
    const w = await world()
    w.ctx.fx.shot = { kind: 'opening', seconds: 5, k: 0 }
    w.go(middle('sea'))
    expect(w.plates.show(false)).toBe(true)
    w.go(middle('windows'))
    expect(w.plates.show(false)).toBe(true)
    expect(w.drawn).toEqual(['sea', 'windows'])
    w.go(v(SHOTS[2].from))
    expect(w.plates.show(false)).toBe(false)
    expect(w.plates.group.visible).toBe(false)
    w.ctx.fx.shot = null
    w.go(middle('sea'))
    expect(w.plates.show(false)).toBe(false)
    expect(w.plates.show(true)).toBe(false)
    expect(w.plates.group.visible).toBe(true)
  })
  it('lets go of them once the run has begun, and has them again in the menu', async () => {
    const w = await world()
    expect(w.sent()).toBe(FILES)
    let gone = 0
    w.plates.group.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined
      ;(m?.uniforms.pPicture?.value as THREE.Texture | undefined)?.addEventListener('dispose', () => gone++)
    })
    w.bus.emit('run:start', { seed: 1 })
    w.ctx.now = -4
    w.ctx.fx.shot = { kind: 'opening', seconds: 5, k: 0.2 }
    w.go(middle('sea'))
    expect(w.plates.show(false)).toBe(true)
    expect(gone).toBe(0)
    w.ctx.fx.shot = null
    w.ctx.now = 1
    expect(w.plates.show(false)).toBe(false)
    expect(gone).toBe(shots.reduce((n, s) => n + s.layers.length, 0))
    await w.plates.fill()
    expect(w.sent()).toBe(FILES)
    w.bus.emit('screen', { screen: 'menu', from: 'over' })
    await settle()
    expect(w.sent()).toBe(FILES * 2)
    w.ctx.now = -4
    w.ctx.fx.shot = { kind: 'opening', seconds: 5, k: 0.2 }
    expect(w.plates.show(false)).toBe(true)
  })
  it('keeps the full panorama when a small device takes the building at half size', async () => {
    await world('low')
    expect(
      asked
        .map(o => o.resizeWidth)
        .filter(Boolean)
        .sort(),
    ).toEqual(shots.flatMap(s => s.layers.map(l => Math.round(l.width * 0.5))).sort())
    asked = []
    await world('high')
    expect(asked.some(o => o.resizeWidth)).toBe(false)
  })
  it('disposes all plate textures on teardown', async () => {
    const w = await world()
    let gone = 0
    w.plates.group.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined
      ;(m?.uniforms.pPicture?.value as THREE.Texture | undefined)?.addEventListener('dispose', () => gone++)
    })
    w.plates.dispose()
    expect(gone).toBe(shots.reduce((n, s) => n + s.layers.length, 0))
  })
})
