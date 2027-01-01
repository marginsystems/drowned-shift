// What the drowned need from other parts, in a few lines, so that their tests and pages do not reach into other folders.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Assets, Bus, Events } from '../../src/contract.ts'

export function stubBus(): Bus {
  const all: { name: keyof Events; fn: (e: never) => void }[] = []
  return {
    on(name, fn) {
      const one = { name, fn: fn as (e: never) => void }
      all.push(one)
      return () => {
        all.splice(all.indexOf(one), 1)
      }
    },
    emit(name, e) {
      for (const a of all) if (a.name === name) a.fn(e as never)
    },
  }
}
export function stubAssets(local: readonly string[] = []): Assets {
  const get = async (p: string) => {
    const r = await fetch(p)
    if (!r.ok) throw new Error(`${p}: ${r.status}`)
    return r
  }
  return {
    gltf: p => new GLTFLoader().loadAsync(p),
    texture: () => Promise.reject(new Error('no textures here')),
    json: async p => (await get(p)).json(),
    binary: async p => (await get(p)).arrayBuffer(),
    pixels: async p => createImageBitmap(await (await get(p)).blob()),
    optional: async (load, key) => {
      if (!local.includes(key)) return null
      try {
        return await load()
      } catch {
        return null
      }
    },
  }
}
