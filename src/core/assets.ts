import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import basisJs from 'three/examples/jsm/libs/basis/basis_transcoder.js?url'
import basisWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url'
import type { Assets } from '../contract.ts'
import { get } from './fetch.ts'
import { unpack } from './packed.ts'
import { forPhone } from './phone.ts'
import { createPictures } from './pictures.ts'

declare const __SIZES__: Record<string, number>
declare const __LOCAL__: string[]
const sizes: Record<string, number> = __SIZES__,
  local = new Set(__LOCAL__)

interface CoreAssets extends Assets {
  readonly progress: number
  again(): Promise<void>
  ready(): Promise<void>
  release(path: string): void
  dropTranscoder(): void
  dispose(): void
}

export function createAssets(renderer: THREE.WebGLRenderer, onProgress: (path: string) => void): CoreAssets {
  let wanted = 0,
    here = 0,
    best = 0
  const kept = new Map<string, Promise<unknown>>()
  const once = <T>(key: string, make: () => Promise<T>): Promise<T> => {
    let p = kept.get(key) as Promise<T> | undefined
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
      const file = forPhone(path, sizes),
        guess = sizes[file] ?? 0
      let got = 0
      wanted += guess
      const data = await get('./' + file, {
        onBytes(n) {
          got += n
          here += n
          if (got > guess) wanted += Math.min(n, got - guess)
          tell(path)
        },
      })
      if (got < guess) wanted -= guess - got
      tell(path)
      return unpack(data)
    })
  const release = (path: string) => kept.delete('bytes:' + path)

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

  const dropTranscoder = () => {
    if (ktx2) {
      ktx2.dispose()
      ktx2 = null
    }
  }

  return {
    get progress() {
      return best
    },
    again: () => pictures.again(),
    ready: () => pictures.ready(),
    release(path) {
      release(path)
    },
    dropTranscoder,
    dispose() {
      pictures.dispose()
      dropTranscoder()
      kept.clear()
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

function holds(data: ArrayBuffer, word: string): boolean {
  const v = new DataView(data)
  if (data.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67) return false
  return new TextDecoder()
    .decode(new Uint8Array(data, 20, Math.min(v.getUint32(12, true), data.byteLength - 20)))
    .includes(word)
}
