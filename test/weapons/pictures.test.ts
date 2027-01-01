// What the guns take on the graphics card. The files are the real ones, the card and the unpacking are stand-ins that count.
import { existsSync, readFileSync } from 'node:fs'
import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ctx, WeaponId } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { BOARD, SIZE, createPictures, onBoard } from '../../src/weapons/pictures.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const MB = 2 ** 20,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  soon = () => new Promise(r => setTimeout(r, 0))
/** How large a picture is in its file: a WebP says so near its start. */
function sizeOf(b: Uint8Array): [number, number] {
  const v = new DataView(b.buffer, b.byteOffset),
    kind = String.fromCharCode(...b.subarray(12, 16))
  if (kind === 'VP8X') return [(v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(27, true) & 0xffffff) + 1]
  if (kind === 'VP8L') {
    const n = v.getUint32(21, true)
    return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]
  }
  return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff]
}
/** The card: what lies on it, and how often something came. The pictures: how many are unpacked and not closed. */
let card: Map<THREE.Texture, { bytes: number; side: number }>, sent: number, open: number, most: number
beforeEach(() => {
  card = new Map()
  sent = open = most = 0
  const picture = (width: number, height: number) => {
    open++
    most = Math.max(most, open)
    let shut = false
    return {
      width,
      height,
      close() {
        if (!shut) open--
        shut = true
        this.width = this.height = 0
      },
    }
  }
  vi.stubGlobal(
    'createImageBitmap',
    async (from: Blob | { width: number; height: number }, how: { resizeWidth?: number; resizeHeight?: number }) => {
      if (!(from instanceof Blob)) return picture(how.resizeWidth ?? from.width, how.resizeHeight ?? from.height)
      return picture(...sizeOf(new Uint8Array(await from.arrayBuffer())))
    },
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})
const held = () => [...card.values()].reduce((sum, c) => sum + c.bytes, 0) / MB
const renderer = {
  capabilities: { reversedDepthBuffer: false, getMaxAnisotropy: () => 16 },
  initTexture(t: THREE.Texture) {
    const image = t.image as { width: number; height: number } | null
    if (!image) return
    expect(image.width, 'a closed picture').toBeGreaterThan(0)
    expect(card.has(t), 'sent twice without letting go of the first').toBe(false)
    sent++
    card.set(t, { bytes: (image.width * image.height * 16) / 3, side: Math.max(image.width, image.height) })
    const gone = () => {
      card.delete(t)
      t.removeEventListener('dispose', gone)
    }
    t.addEventListener('dispose', gone)
  },
}
const binary = (path: string) => {
  if (!existsSync(`public/${path}`)) return Promise.reject(new Error('404'))
  const b = readFileSync(`public/${path}`)
  return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}

async function game() {
  const s = createStage([box(-60, -1, -60, 60, 0, 60)], [], V(0, 0, 0)),
    ctx = s.ctx as Ctx & Record<string, unknown>
  Object.assign(ctx, { assets: { binary }, renderer })
  Object.assign(ctx.world, {
    wallWeapons: [
      { id: 'wall-lmg', weapon: 'lmg', position: V(40, 0, 0), yaw: 0, zone: 'a' },
      { id: 'wall-smg', weapon: 'smg', position: V(-40, 0, 0), yaw: 0, zone: 'a' },
    ],
  })
  ctx.player = createPlayer(ctx)
  const w = (ctx.weapons = createWeapons(ctx))
  await ctx.player.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  /** So many pictures on the screen, and never more than one map in each of them. */
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) {
      ctx.now += 1 / 60
      w.step(1 / 60)
      const was = sent
      w.frame(1 / 60, 1)
      expect(sent - was).toBeLessThanOrEqual(1)
      await soon()
    }
  }
  /** The longer side of a gun's map on the card. */
  const fine = (id: WeaponId) => {
    let most = 0
    w.model(id).traverse(o => {
      const t = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map
      if (t) most = Math.max(most, card.get(t)?.side ?? 0)
    })
    return most
  }
  return { ctx, w, frames, fine }
}

describe('the pictures of the guns on the graphics card', () => {
  it('are there after loading without a single frame: the gun in the hands whole, the others small, and nothing unpacked is left', async () => {
    const { fine } = await game()
    expect(fine('sidearm')).toBe(SIZE.hands)
    for (const id in GUNS) if (id !== 'sidearm') expect(fine(id as WeaponId), id).toBe(SIZE.far)
    expect(open).toBe(0)
    expect(most, 'three at a time, and a smaller copy of each').toBeLessThanOrEqual(6)
    expect(held()).toBeLessThan(140)
  }, 30000)
  it('take at most 170 MB with two guns, before a board and at the crane, and one map comes per frame', async () => {
    const { ctx, w, frames, fine } = await game()
    // A gun that the new arms do not hold yet has the gloves and sleeves of hands.glb, whole: 24 MB more.
    const limit = () => (w.slots.every(s => !s || s.id in HELDS) ? 170 : 194)
    w.give('pump')
    await frames(120)
    expect(fine('pump')).toBe(SIZE.hands)
    expect(fine('sidearm')).toBe(SIZE.slot)
    expect(held()).toBeLessThan(limit())
    ctx.camera.position.set(38, 1.6, 0)
    await frames(30)
    expect(fine('lmg')).toBe(1024)
    expect(fine('smg')).toBe(SIZE.far)
    expect(held()).toBeLessThan(limit())
    // It is bought: whole within the time that the swap takes, and the Gullscare that went for it is small.
    w.give('lmg')
    await frames(12)
    expect(fine('lmg'), 'a fifth of a second').toBe(SIZE.hands)
    await frames(120)
    expect(fine('pump')).toBe(SIZE.far)
    expect(held()).toBeLessThan(limit())
    ctx.camera.position.set(0, 1.6, 0)
    ctx.bus.emit('crate', { stage: 'lift', at: V(0, 0, 0), seconds: 3 })
    await frames(60)
    for (const id of ['smg', 'harpoon', 'flare'] as const) expect(fine(id), id).toBe(SIZE.crane)
    expect(held()).toBeLessThan(limit())
    ctx.bus.emit('crate', { stage: 'roll', weapon: 'flare', at: V(0, 0, 0), seconds: 3 })
    ctx.bus.emit('crate', { stage: 'offer', weapon: 'flare', at: V(0, 0, 0), seconds: 1 })
    await frames(30)
    expect(fine('flare')).toBe(1024)
    expect(fine('smg')).toBe(SIZE.far)
    expect(held()).toBeLessThan(limit())
    await frames(120)
    expect(fine('flare'), 'it went down again').toBe(SIZE.far)
    expect(open).toBe(0)
  }, 60000)
  it('stay as they were while others unpack, and what nobody wants any more is thrown away', async () => {
    const { w, frames, fine, ctx } = await game()
    w.give('pump')
    await frames(120)
    const was = held()
    for (let i = 0; i < 9; i++) {
      w.give(i % 2 ? 'pump' : 'sidearm')
      await frames(3)
      for (const id in GUNS) expect(fine(id as WeaponId), id).toBeGreaterThan(0)
    }
    w.give('pump')
    await frames(150)
    expect(fine('pump')).toBe(SIZE.hands)
    expect(fine('sidearm')).toBe(SIZE.slot)
    expect(held()).toBeCloseTo(was, 5)
    expect(open).toBe(0)
    expect(ctx.weapons.slots[1]?.id).toBe('pump')
  }, 60000)
  it('come back by themselves when the card was taken away, also where no frame is drawn', async () => {
    const { ctx, w, frames, fine } = await game()
    w.give('pump')
    await frames(120)
    const was = held()
    card.clear()
    const jobs: Promise<unknown>[] = []
    ctx.bus.emit('graphics:restored', {
      wait: p => {
        jobs.push(p)
      },
    })
    expect(jobs).toHaveLength(1)
    await Promise.all(jobs)
    expect(held()).toBeCloseTo(was, 5)
    expect(fine('pump')).toBe(SIZE.hands)
    expect(open).toBe(0)
  }, 30000)
  it('of a board get finer on the way to it and do not go back and forth on a line', () => {
    let size: number = onBoard(30, 0)
    expect(size).toBe(SIZE.far)
    for (const { to, size: fine } of [...BOARD].reverse()) {
      size = onBoard(to - 0.01, size)
      expect(size).toBe(fine)
      expect(onBoard(to + 1, size)).toBe(fine)
      expect(onBoard(to + 1.6, size)).toBeLessThan(fine)
    }
  })
  it('that do not unpack while memory is short are tried again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}),
      good = createImageBitmap
    let bad = 2
    const p = createPictures({ assets: { binary }, renderer, bus: { on: () => () => {} } } as unknown as Ctx)
    await p.gltf('weapons/pump.glb')
    p.want('pump', 1024)
    await p.all()
    const small = p.held()
    vi.stubGlobal('createImageBitmap', (...a: Parameters<typeof good>) =>
      bad-- > 0 ? Promise.reject(new Error('no memory')) : good(...a),
    )
    p.want('pump', 2048)
    await p.all()
    expect(p.held()).toBe(small * 4)
    // For longer than it is tried: the old maps stay, and the next size that is wanted comes.
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('no memory')))
    p.want('pump', 512)
    await p.all()
    expect(p.held()).toBe(small * 4)
    vi.stubGlobal('createImageBitmap', good)
    p.want('pump', 1024)
    await p.all()
    expect(p.held()).toBe(small)
    expect(open).toBe(0)
    warn.mockRestore()
  })
  it('that do not unpack are said once and stop nobody', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('not a picture')))
    const p = createPictures({ assets: { binary }, renderer, bus: { on: () => () => {} } } as unknown as Ctx)
    await p.gltf('weapons/pump.glb')
    p.want('pump', 1024)
    await p.all()
    expect(p.held()).toBe(0)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})
