// The pictures inside the models. Unpacked, each of 2048 × 2048 takes 16 MB, and three.js keeps it for good beside the copy on the graphics card:
// 600 MB for the guns and the drowned. Here only the packed file stays, a megabyte or less, for the day the graphics card is lost.
import * as THREE from 'three'
import type { GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { isPhone } from './phone.ts'

/** Milliseconds until a picture that did not unpack is tried once more. */
const AGAIN = 1000
/** Longest side of a model picture on a phone: keeps the drowned under a quarter of their desktop graphics memory. */
const PHONE_MAX = 512

/** on: those of its textures that are on the graphics card. */
interface Held {
  file: Blob
  textures: Set<THREE.Texture>
  on: Set<THREE.Texture>
}

export interface Pictures {
  /** For GLTFLoader.register. */
  plugin(parser: GLTFParser): { name: string }
  /** For a model that has just been read: each of its pictures is let go as soon as it is on the graphics card. */
  watch(root: THREE.Object3D): void
  /** Unpacks and sends those that were on the graphics card again, one after the other, when it is back. */
  again(): Promise<void>
  /** When all that were taken off the card so far have their picture again, or did not get it at the first try. */
  ready(): Promise<void>
}

export function createPictures(renderer: THREE.WebGLRenderer): Pictures {
  const files = new WeakMap<object, Blob>(),
    held = new Map<THREE.Source, Held>()
  // One after the other: ten guns at once would be half a gigabyte that nobody needs at the same time.
  let line: Promise<unknown> = Promise.resolve(),
    turn = 0
  const unpack = (file: Blob) => {
    const p = line.then(async () => {
      const bmp = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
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
        return small
      } catch {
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
        const got = await fetch(url)
        if (!got.ok) throw new Error(`${got.status} for a picture`)
        const file = await got.blob(),
          picture = await unpack(file)
        files.set(picture, file)
        onLoad?.(picture)
      })().catch(e => onError?.(e))
    }
  }
  /** Two textures can share a picture. It goes when the last of them is on the card. */
  function sent(source: THREE.Source, h: Held, t: THREE.Texture) {
    h.on.add(t)
    if (h.on.size === h.textures.size) {
      ;(source.data as ImageBitmap | null)?.close()
      source.data = null
    }
  }
  /** Somebody took it off the card. Whoever draws with it again finds its picture, as three.js has it. */
  function gone(source: THREE.Source, h: Held, t: THREE.Texture) {
    if (h.on.delete(t)) wake(source, h)
  }
  /** It could be unpacked once, so if it can't be now, memory is short, and it is tried until it can. three.js asks for it with every draw. */
  function wake(source: THREE.Source, h: Held) {
    if (source.data || h.on.size === h.textures.size) return
    unpack(h.file).then(
      p => {
        if (source.data || h.on.size === h.textures.size) p.close()
        else source.data = p
      },
      () => {
        setTimeout(wake, AGAIN, source, h)
      },
    )
  }
  return {
    async ready() {
      await line
    },
    plugin(parser) {
      // Browsers that cannot do it this way get an <img> from three.js, and those look after their memory themselves.
      const p = parser as unknown as { textureLoader: THREE.Loader & { isImageBitmapLoader?: boolean } }
      if (p.textureLoader.isImageBitmapLoader) p.textureLoader = new Loader(p.textureLoader.manager)
      return { name: 'pictures' }
    },
    watch(root) {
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
      const mine = ++turn
      for (const [source, h] of held) {
        if (!h.on.size) continue
        const picture = await unpack(h.file)
        if (mine !== turn) {
          picture.close()
          return
        } // the graphics card went a second time, and a newer one is at it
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
  }
}
