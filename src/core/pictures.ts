import * as THREE from 'three'
import type { GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { isPhone } from './phone.ts'

const AGAIN = 1000
const PHONE_MAX = 512

interface Held {
  file: Blob
  textures: Set<THREE.Texture>
  on: Set<THREE.Texture>
}

interface Pictures {
  plugin(parser: GLTFParser): { name: string }
  watch(root: THREE.Object3D): void
  again(): Promise<void>
  ready(): Promise<void>
  dispose(): void
}

export function createPictures(renderer: THREE.WebGLRenderer): Pictures {
  const files = new WeakMap<object, Blob>(),
    held = new Map<THREE.Source, Held>(),
    timers = new Set<ReturnType<typeof setTimeout>>()
  let line: Promise<unknown> = Promise.resolve(),
    turn = 0,
    disposed = false
  const unpack = (file: Blob) => {
    const p = line.then(async () => {
      if (disposed) throw new Error('disposed')
      const bmp = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      if (disposed) {
        bmp.close()
        throw new Error('disposed')
      }
      if (!isPhone()) return bmp
      const top = Math.max(bmp.width, bmp.height)
      if (top <= PHONE_MAX) return bmp
      const scale = PHONE_MAX / top
      try {
        const small = await createImageBitmap(bmp, {
          resizeWidth: Math.max(1, Math.round(bmp.width * scale)),
          resizeHeight: Math.max(1, Math.round(bmp.height * scale)),
          resizeQuality: 'high',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        })
        bmp.close()
        if (disposed) {
          small.close()
          throw new Error('disposed')
        }
        return small
      } catch {
        if (disposed) {
          bmp.close()
          throw new Error('disposed')
        }
        return bmp
      }
    })
    line = p.catch(() => {})
    return p
  }

  class Loader extends THREE.ImageBitmapLoader {
    override load(
      url: string,
      onLoad?: (picture: ImageBitmap) => void,
      _onProgress?: unknown,
      onError?: (e: unknown) => void,
    ): undefined {
      void (async () => {
        if (disposed) return
        const got = await fetch(url)
        if (!got.ok) throw new Error(`${got.status} for a picture`)
        if (disposed) return
        const file = await got.blob(),
          picture = await unpack(file)
        if (disposed) {
          picture.close()
          return
        }
        files.set(picture, file)
        onLoad?.(picture)
      })().catch(e => {
        if (!disposed) onError?.(e)
      })
    }
  }
  function sent(source: THREE.Source, h: Held, t: THREE.Texture) {
    if (disposed) return
    h.on.add(t)
    if (h.on.size === h.textures.size) {
      ;(source.data as ImageBitmap | null)?.close()
      source.data = null
    }
  }
  function gone(source: THREE.Source, h: Held, t: THREE.Texture) {
    if (disposed) return
    if (h.on.delete(t)) wake(source, h)
  }
  function wake(source: THREE.Source, h: Held) {
    if (disposed || source.data || h.on.size === h.textures.size) return
    unpack(h.file).then(
      p => {
        if (disposed || source.data || h.on.size === h.textures.size) p.close()
        else source.data = p
      },
      () => {
        if (disposed) return
        const id = setTimeout(() => {
          timers.delete(id)
          wake(source, h)
        }, AGAIN)
        timers.add(id)
      },
    )
  }
  return {
    async ready() {
      await line
    },
    plugin(parser) {
      const p = parser as unknown as { textureLoader: THREE.Loader & { isImageBitmapLoader?: boolean } }
      if (p.textureLoader.isImageBitmapLoader) p.textureLoader = new Loader(p.textureLoader.manager)
      return { name: 'pictures' }
    },
    watch(root) {
      if (disposed) return
      root.traverse(o => {
        for (const m of [(o as THREE.Mesh).material].flat())
          if (m)
            for (const t of Object.values(m) as unknown[]) {
              if (!(t instanceof THREE.Texture) || !t.source.data) continue
              const { source } = t,
                file = files.get(source.data as object)
              if (!file) continue
              let h = held.get(source)
              if (!h) held.set(source, (h = { file, textures: new Set(), on: new Set() }))
              const mine = h
              if (mine.textures.has(t)) continue
              mine.textures.add(t)
              t.onUpdate = () => sent(source, mine, t)
              t.addEventListener('dispose', () => gone(source, mine, t))
            }
      })
    },
    async again() {
      if (disposed) return
      const mine = ++turn
      for (const [source, h] of held) {
        if (disposed || !h.on.size) continue
        const picture = await unpack(h.file)
        if (disposed || mine !== turn) {
          picture.close()
          return
        }
        ;(source.data as ImageBitmap | null)?.close()
        source.data = picture
        const back = [...h.on]
        h.on.clear()
        for (const t of back) {
          t.needsUpdate = true
          renderer.initTexture(t)
        }
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      turn++
      for (const id of timers) clearTimeout(id)
      timers.clear()
      for (const [source, h] of held) {
        ;(source.data as ImageBitmap | null)?.close?.()
        source.data = null
        h.textures.clear()
        h.on.clear()
      }
      held.clear()
    },
  }
}
