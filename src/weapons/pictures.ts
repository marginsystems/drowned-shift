import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Assets, Ctx } from '../contract.ts'
import { isPhone, releaseBytes } from '../core/phone.ts'
import { unpack } from './unpack.ts'
import UnpackWorker from './unpack.worker.ts?worker&inline'

export const SIZE = { hands: 2048, slot: 1024, crane: 512, far: 256 } as const

export const BOARD = [
  { to: 4, size: 1024 },
  { to: 9, size: 512 },
] as const

const ROOM = 1.5

const HANDS = 3

const TRIES = 3

export function onBoard(metres: number, was: number): number {
  for (const { to, size } of BOARD) if (metres < to + (was >= size ? ROOM : 0)) return size
  return SIZE.far
}

interface Picture {
  file: File
  packed: Uint8Array<ArrayBuffer>
  texture: THREE.Texture
  full: number
  has: number
  asked: number
  failed: number
  bytes: number
}
interface File {
  size: number
  pictures: Picture[]
}
interface Unpacked {
  picture: Picture
  size: number
  image: ImageBitmap
}
interface Pictures {
  gltf: Assets['gltf']
  want(name: string, size: number): void

  frame(): void

  all(): Promise<void>

  held(name?: string): number
  dispose(): void
}

export function createPictures(ctx: Pick<Ctx, 'assets' | 'renderer' | 'bus'>): Pictures {
  const files = new Map<string, File>(),
    here: Unpacked[] = [],
    done: (() => void)[] = [],
    work = createWork(),
    phone = isPhone()
  let busy = 0,
    rush = false,
    warned = false,
    disposed = false
  const sharp = Math.min(16, ctx.renderer.capabilities.getMaxAnisotropy?.() ?? 1),
    goal = (p: Picture) => Math.min(p.file.size, p.full)

  function open(name: string, data: ArrayBuffer) {
    const file: File = { size: 0, pictures: [] },
      long = new DataView(data).getUint32(12, true),
      start = 20 + long + 8
    interface Json {
      textures: { source?: number; sampler?: number; extensions?: { EXT_texture_webp?: { source: number } } }[]
      images: { name?: string; bufferView: number }[]
      bufferViews: { byteOffset?: number; byteLength: number }[]
      samplers?: { wrapS?: number; wrapT?: number }[]
    }
    const wrap = (how?: number) =>
      how === 33071 ? THREE.ClampToEdgeWrapping : how === 33648 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping

    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(parser => ({
      name: 'EXT_texture_webp',
      loadTexture(i: number) {
        const json = parser.json as Json,
          t = json.textures[i],
          image = json.images[t.extensions?.EXT_texture_webp?.source ?? t.source ?? 0],
          view = json.bufferViews[image.bufferView],
          how = json.samplers?.[t.sampler ?? -1]
        const texture = new THREE.Texture()
        texture.name = image.name ?? ''
        texture.flipY = false
        texture.anisotropy = sharp
        texture.wrapS = wrap(how?.wrapS)
        texture.wrapT = wrap(how?.wrapT)
        const offset = start + (view.byteOffset ?? 0)
        file.pictures.push({
          file,
          packed: new Uint8Array(data.slice(offset, offset + view.byteLength)),
          texture,
          full: Infinity,
          has: 0,
          asked: 0,
          failed: 0,
          bytes: 0,
        })
        return Promise.resolve(texture)
      },
    }))
    files.set(name, file)
    return loader.parseAsync(data, '')
  }

  function next(): Picture | null {
    let best: Picture | null = null
    for (const f of files.values())
      for (const p of f.pictures) if (f.size && p.asked !== goal(p) && (!best || f.size > best.file.size)) best = p
    return best
  }
  function ask() {
    if (disposed) return
    for (let p; busy < HANDS && (p = next());) {
      const picture = p,
        size = goal(p)
      picture.asked = size
      if (size === picture.has) continue
      busy++
      work
        .run(picture.packed, size)
        .then(
          ({ image, full }) => {
            if (disposed) {
              image.close()
              return
            }
            picture.full = full
            picture.failed = 0
            if (picture.asked === size) picture.asked = goal(picture)
            here.push({ picture, size: Math.min(size, full), image })
            if (rush) send()
          },
          (e: unknown) => {
            if (disposed) return
            if (++picture.failed < TRIES) picture.asked = 0
            if (!warned) {
              warned = true
              console.warn('A picture of a gun did not unpack:', e)
            }
          },
        )
        .finally(() => {
          busy--
          if (!disposed) ask()
        })
    }
    if (rush && !busy && !here.length) {
      rush = false
      for (const f of done.splice(0)) f()
    }
  }

  function send() {
    for (let u; (u = here.shift());) {
      const { picture: p, size, image } = u,
        t = p.texture
      if (size !== goal(p) || size === p.has) {
        image.close()
        continue
      }
      if (p.has) t.dispose()
      t.image = image
      t.needsUpdate = true
      ctx.renderer.initTexture(t)
      p.has = size
      p.bytes = (image.width * image.height * 4 * 4) / 3
      image.close()
      t.image = null
      return
    }
  }

  ctx.bus.on('graphics:restored', e => {
    if (disposed) return
    for (const f of files.values()) for (const p of f.pictures) p.has = p.asked = p.bytes = 0
    e.wait(all())
  })
  const all = () =>
    disposed
      ? Promise.resolve()
      : new Promise<void>(yes => {
          done.push(yes)
          rush = true
          while (here.length) send()
          ask()
        })
  return {
    async gltf(path) {
      if (!('binary' in ctx.assets)) return (ctx.assets as Assets).gltf(path)
      const data = await ctx.assets.binary(path)
      const { scene, animations } = await open(path.replace(/^.*\/|\.glb$/g, ''), data)
      releaseBytes(ctx.assets, path)
      return { scene, animations }
    },
    want(name, size) {
      if (disposed) return
      const f = files.get(name),
        target = phone && size > 0 ? Math.max(128, size >> 1) : size
      if (f && f.size !== target) {
        f.size = target
        for (const p of f.pictures) if (p.failed) p.failed = p.asked = 0
        ask()
      }
    },
    frame() {
      if (!disposed && here.length) send()
    },
    all,
    held(name) {
      let sum = 0
      for (const [n, f] of files) if (!name || n === name) for (const p of f.pictures) sum += p.bytes
      return sum
    },
    dispose() {
      if (disposed) return
      disposed = true
      work.dispose()
      for (const u of here.splice(0)) u.image.close()
      for (const f of files.values()) {
        f.size = 0
        for (const p of f.pictures) p.texture.dispose()
      }
      files.clear()
      for (const f of done.splice(0)) f()
    },
  }
}

interface Answer {
  id: number
  image: ImageBitmap
  full: number
  error?: string
}

interface Work {
  run: typeof unpack
  dispose(): void
}

function createWork(): Work {
  interface Job {
    packed: Uint8Array<ArrayBuffer>
    size: number
    yes: (got: { image: ImageBitmap; full: number }) => void
    no: (e: Error) => void
  }
  const jobs = new Map<number, Job>()
  let worker: Worker | null | undefined,
    count = 0,
    disposed = false
  const alone = (j: Job) => {
    if (disposed) {
      j.no(new Error('disposed'))
      return
    }
    unpack(j.packed, j.size).then(j.yes, j.no)
  }
  const give = () => {
    worker = null
    for (const j of jobs.values()) alone(j)
    jobs.clear()
  }
  function begin() {
    try {
      const w = (worker = new UnpackWorker())
      w.onmessage = (e: MessageEvent<Answer>) => {
        const j = jobs.get(e.data.id)
        jobs.delete(e.data.id)
        if (!j || disposed) {
          e.data.image?.close()
          return
        }
        if (e.data.error) alone(j)
        else j.yes(e.data)
      }
      w.onerror = e => {
        e.preventDefault?.()
        w.terminate()
        if (disposed) {
          worker = null
          return
        }
        give()
      }
    } catch {
      worker = null
    }
  }
  return {
    run: (packed, size) =>
      new Promise((yes, no) => {
        if (disposed) {
          no(new Error('disposed'))
          return
        }
        const job = { packed, size, yes, no }
        if (worker === undefined) begin()
        if (!worker) {
          alone(job)
          return
        }
        const own = packed.slice()
        jobs.set(++count, job)
        worker.postMessage({ id: count, packed: own, size }, [own.buffer])
      }),
    dispose() {
      disposed = true
      if (worker) {
        worker.terminate()
        worker = null
      }
      for (const j of jobs.values()) j.no(new Error('disposed'))
      jobs.clear()
    },
  }
}
