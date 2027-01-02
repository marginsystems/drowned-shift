import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { isPhone } from '../../src/core/phone.ts'
import { createPictures } from '../../src/core/pictures.ts'
import { disposeGraphics, installPageHide } from '../../src/core/teardown.ts'
import { Sheet } from '../../src/stations/materials.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { createPlayer } from '../../src/player/index.ts'
import { box, createStage } from '../player/room.ts'

function stubPointer(coarse: boolean) {
  vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q === '(pointer: coarse)' ? coarse : false }) })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('phone detection and teardown', () => {
  it('decides phone mode solely from (pointer: coarse)', () => {
    expect(isPhone()).toBe(false)
    stubPointer(false)
    expect(isPhone()).toBe(false)
    stubPointer(true)
    expect(isPhone()).toBe(true)
  })

  it('ignores bfcache pagehide (persisted=true) and disposes once on non-persisted pagehide', () => {
    const listeners = new Map<string, Set<(e: Event) => void>>()
    const win = {
      addEventListener(name: string, fn: EventListenerOrEventListenerObject) {
        let s = listeners.get(name)
        if (!s) listeners.set(name, (s = new Set()))
        s.add(fn as (e: Event) => void)
      },
      removeEventListener(name: string, fn: EventListenerOrEventListenerObject) {
        listeners.get(name)?.delete(fn as (e: Event) => void)
      },
    }
    const fire = (persisted: boolean) => {
      for (const fn of listeners.get('pagehide') ?? []) fn({ persisted } as PageTransitionEvent)
    }
    const onDispose = vi.fn()
    const off = installPageHide(win, onDispose)
    fire(true)
    expect(onDispose).not.toHaveBeenCalled()
    fire(false)
    expect(onDispose).toHaveBeenCalledTimes(1)
    fire(false)
    expect(onDispose).toHaveBeenCalledTimes(1)
    off()
    expect(listeners.get('pagehide')?.size ?? 0).toBe(0)
  })

  it('disposes scene geometries, materials, textures, shader uniforms, and loses the WebGL context', () => {
    const scene = new THREE.Scene()
    const map = new THREE.Texture(),
      uTex = new THREE.Texture(),
      env = new THREE.Texture()
    const g1 = new THREE.BoxGeometry(),
      g2 = new THREE.PlaneGeometry()
    const m1 = new THREE.MeshStandardMaterial({ map })
    const m2 = new THREE.ShaderMaterial({ uniforms: { uTex: { value: uTex } } })
    scene.add(new THREE.Mesh(g1, m1), new THREE.Mesh(g2, m2))
    scene.environment = env

    const spies = [map, uTex, env, m1, m2, g1, g2].map(x => vi.spyOn(x, 'dispose'))
    const loseContext = vi.fn(),
      renderListsDispose = vi.fn(),
      rendererDispose = vi.fn(),
      extra = vi.fn()
    const renderer = {
      renderLists: { dispose: renderListsDispose },
      dispose: rendererDispose,
      getContext: () => ({
        isContextLost: () => false,
        getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext } : null),
      }),
    } as unknown as THREE.WebGLRenderer

    disposeGraphics(scene, renderer, extra)
    expect(extra).toHaveBeenCalledTimes(1)
    for (const s of spies) expect(s).toHaveBeenCalledTimes(1)
    expect(renderListsDispose).toHaveBeenCalledTimes(1)
    expect(rendererDispose).toHaveBeenCalledTimes(1)
    expect(loseContext).toHaveBeenCalledTimes(1)
  })
})

describe('phone picture downscaling', () => {
  it('caps decoded GLB bitmaps to 512px on touch devices and leaves desktop bitmaps intact', async () => {
    const calls: { resizeWidth?: number; resizeHeight?: number }[] = []
    let closed = 0
    vi.stubGlobal('fetch', () =>
      Promise.resolve({ ok: true, blob: () => Promise.resolve(new Blob([new Uint8Array(4)])) }),
    )
    vi.stubGlobal('createImageBitmap', (src: unknown, opts?: { resizeWidth?: number; resizeHeight?: number }) => {
      if (opts?.resizeWidth)
        calls.push({
          resizeWidth: opts.resizeWidth,
          ...(opts.resizeHeight !== undefined && { resizeHeight: opts.resizeHeight }),
        })
      const w = opts?.resizeWidth ?? 2048,
        h = opts?.resizeHeight ?? 1024
      return Promise.resolve({
        width: w,
        height: h,
        close() {
          closed++
        },
        src,
      })
    })

    const loadOne = async () => {
      const gpu = { initTexture() {} } as unknown as THREE.WebGLRenderer
      const pictures = createPictures(gpu)
      const parser = { textureLoader: new THREE.ImageBitmapLoader() }
      pictures.plugin(parser as never)
      return new Promise<ImageBitmap>((yes, no) => parser.textureLoader.load('x', pic => yes(pic), undefined, no))
    }

    stubPointer(false)
    const desk = await loadOne()
    expect([desk.width, desk.height]).toEqual([2048, 1024])
    expect(calls).toHaveLength(0)

    stubPointer(true)
    const phone = await loadOne()
    expect([phone.width, phone.height]).toEqual([512, 256])
    expect(calls).toEqual([{ resizeWidth: 512, resizeHeight: 256 }])
    expect(closed).toBe(1)
  })
})

describe('phone lazy weapon loading and upright menu copy', () => {
  it('loads only starting weapon files before menu on phone and fetches others on demand', async () => {
    stubPointer(true)
    const fetched: string[] = []
    const makeScene = () => {
      const scene = new THREE.Group(),
        gun = new THREE.Group()
      gun.name = 'gun'
      const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
      body.name = 'body'
      gun.add(body)
      scene.add(gun)
      return scene
    }
    const makeBoards = () => {
      const scene = new THREE.Group()
      for (const id of [
        'sidearm',
        'pump',
        'carbine',
        'smg',
        'lever',
        'lmg',
        'harpoon',
        'flare',
        'machete',
        'cleaver',
        'saw',
      ]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
        m.name = id
        scene.add(m)
      }
      return scene
    }
    const gltf = (path: string) => {
      fetched.push(path)
      if (path === 'weapons/arms.glb') return Promise.reject(new Error('skip arms in unit test'))
      return Promise.resolve({ scene: path === 'weapons/boards.glb' ? makeBoards() : makeScene(), animations: [] })
    }
    const s = createStage([box(-20, -1, -20, 20, 0, 20)], [], new THREE.Vector3(0, 0, 0))
    const ctx = s.ctx as Ctx & Record<string, unknown>
    Object.assign(ctx, {
      assets: { gltf },
      renderer: { capabilities: { reversedDepthBuffer: false, getMaxAnisotropy: () => 1 }, initTexture() {} },
    })
    ctx.player = createPlayer(ctx)
    const weapons = (ctx.weapons = createWeapons(ctx))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await ctx.player.init()
    await weapons.init()
    warn.mockRestore()

    expect(fetched).toContain('weapons/sidearm.glb')
    expect(fetched).toContain('weapons/knife.glb')
    expect(fetched).toContain('weapons/boards.glb')
    expect(fetched).not.toContain('weapons/pump.glb')
    expect(fetched).not.toContain('weapons/cleaver.glb')
    expect(fetched).not.toContain('weapons/lmg.glb')

    expect(weapons.model('pump').getObjectByName('light')).toBeDefined()

    weapons.give('pump')
    await new Promise(r => setTimeout(r, 10))
    expect(fetched).toContain('weapons/pump.glb')
  })

  it('uses non-blocking sideways wording for upright phones', () => {
    const menus = readFileSync(new URL('../../src/ui/menus.ts', import.meta.url), 'utf8')
    expect(menus).toContain('Wider view: hold the phone sideways')
    expect(menus).not.toContain('Turn the phone on its side')
  })

  it('zeros the stations Sheet canvas backing store when disposed', () => {
    const canvas = { width: 0, height: 0, getContext: () => null }
    vi.stubGlobal('document', { createElement: () => canvas })
    const sheet = new Sheet(512, 1, 512)
    expect([canvas.width, canvas.height]).toEqual([512, 512])
    sheet.dispose()
    expect([canvas.width, canvas.height]).toEqual([0, 0])
  })
})
