// Every file of the game comes through here: one queue, one progress, one retry, and one shared result per path.
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import basisJs from 'three/examples/jsm/libs/basis/basis_transcoder.js?url'
import basisWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url'
import type { Assets } from '../contract.ts'
import { get } from './fetch.ts'
import { unpack } from './packed.ts'
import { createPictures } from './pictures.ts'

// Both are filled in by vite.config.ts from what lies in public/ when the game is built.
declare const __SIZES__: Record<string, number>
declare const __LOCAL__: string[]
const sizes: Record<string, number> = __SIZES__,
  local = new Set(__LOCAL__)

export interface CoreAssets extends Assets {
  readonly progress: number
  /** Sends the pictures of the models again, after the graphics card was lost. */
  again(): Promise<void>
  /** When the pictures that somebody took off the graphics card are there to be drawn again. */
  ready(): Promise<void>
  /** Drops the cached raw bytes of a one-shot binary once its owner has parsed it. */
  release(path: string): void
  /** Terminates the KTX2 Basis transcoder worker once startup textures are decoded. */
  dropTranscoder(): void
}

export function createAssets(renderer: THREE.WebGLRenderer, onProgress: (path: string) => void): CoreAssets {
  let wanted = 0,
    here = 0,
    best = 0
  const kept = new Map<string, Promise<unknown>>()
  const once = <T>(key: string, make: () => Promise<T>): Promise<T> => {
    let p = kept.get(key) as Promise<T> | undefined
    // What failed is not kept, so that a second try can work.
    if (!p) {
      kept.set(key, (p = make()))
      p.catch(() => kept.delete(key))
    }
    return p
  }
  const tell = (path: string) => {
    best = Math.max(best, wanted ? Math.min(here / wanted, 1) : 0)
    onProgress(path)
  }
  const bytes = (path: string) =>
    once('bytes:' + path, async () => {
      const guess = sizes[path] ?? 0
      let got = 0
      wanted += guess
      const data = await get('./' + path, {
        onBytes(n) {
          got += n
          here += n
          if (got > guess) wanted += Math.min(n, got - guess)
          tell(path)
        },
      })
      if (got < guess) wanted -= guess - got // served smaller than it lies here
      tell(path)
      return unpack(data)
    })
  // Files are held once, by whoever parsed them, not a second time as raw bytes. Those for pixels() are held here, since nobody else does.
  const release = (path: string) => kept.delete('bytes:' + path)

  // The Basis decoder has a fixed name in the loader and a hashed one in the build. It is only fetched when a .ktx2 is.
  const manager = new THREE.LoadingManager()
  manager.setURLModifier(url =>
    url.endsWith('basis_transcoder.js') ? basisJs : url.endsWith('basis_transcoder.wasm') ? basisWasm : url,
  )
  let ktx2: KTX2Loader | null = null
  const basis = () =>
    (ktx2 ??= new KTX2Loader(manager).setTranscoderPath('./').setWorkerLimit(1).detectSupport(renderer))
  const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    pictures = createPictures(renderer)
  const models = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).register(p => pictures.plugin(p))

  async function picture(data: ArrayBuffer): Promise<THREE.Texture> {
    const url = URL.createObjectURL(new Blob([data])),
      image = new Image()
    try {
      image.src = url
      await image.decode()
    } finally {
      URL.revokeObjectURL(url)
    }
    const t = new THREE.Texture(image)
    t.needsUpdate = true
    return t
  }
  const decode = (data: ArrayBuffer) =>
    new Promise<THREE.Texture>((yes, no) => {
      void basis().parse(data, yes, no)
    })

  return {
    get progress() {
      return best
    },
    again: () => pictures.again(),
    ready: () => pictures.ready(),
    release(path) {
      release(path)
    },
    dropTranscoder() {
      if (ktx2) {
        ktx2.dispose()
        ktx2 = null
      }
    },
    gltf: path =>
      once('gltf:' + path, async () => {
        const data = await bytes(path)
        if (path.endsWith('.ktx2.glb') || holds(data, 'KHR_texture_basisu')) models.setKTX2Loader(basis())
        const { scene, animations } = await models.parseAsync(data, './' + path.slice(0, path.lastIndexOf('/') + 1))
        release(path)
        pictures.watch(scene)
        return { scene, animations }
      }),
    texture: (path, { srgb = false, repeat = false } = {}) =>
      once(`texture:${srgb}:${repeat}:${path}`, async () => {
        const data = await bytes(path),
          t = path.endsWith('.ktx2') ? await decode(data) : await picture(data)
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = sharp
        release(path)
        return t
      }),
    json: <T>(path: string) =>
      once('json:' + path, async () => {
        const data = await bytes(path)
        release(path)
        return JSON.parse(new TextDecoder().decode(data)) as T
      }),
    binary: bytes,
    // Not from an <img>: the browser soon forgets what it decoded for one, and does it again on the main thread, half a second for a large one.
    // The file stays: it is asked for again when the graphics card was lost, maybe with no connection by then.
    pixels: async path => createImageBitmap(new Blob([await bytes(path)])),
    optional: async (load, key) => {
      if (!local.has(key)) return null
      try {
        return await load()
      } catch (e) {
        console.info(`Doing without ${key}: ${(e as Error).message}`)
        return null
      }
    },
  }
}

/** Looks for a word in the JSON part of a .glb, which comes first. */
function holds(data: ArrayBuffer, word: string): boolean {
  const v = new DataView(data)
  if (data.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67) return false
  return new TextDecoder()
    .decode(new Uint8Array(data, 20, Math.min(v.getUint32(12, true), data.byteLength - 20)))
    .includes(word)
}
