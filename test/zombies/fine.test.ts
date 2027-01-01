import { readFileSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { PIECE, STIFF } from '../../src/zombies/outfits.ts'
import { FINE, LAYERS, SHEET, plainSheet, slopes } from '../../src/zombies/fine.ts'
import { sourceOnOneLine } from './stage.ts'

const own = sourceOnOneLine('src/zombies/view.ts')

it('the picture of the fine surface is there, as large as the game expects it, and small to load', () => {
  const file = 'public/zombies/detail.webp',
    b = readFileSync(file)
  expect(statSync(file).size).toBeLessThan(600 * 1024)
  expect(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16)).toBe('RIFFWEBPVP8 ')
  expect(b.readUInt16LE(26) & 0x3fff).toBe(SHEET.size)
  expect(b.readUInt16LE(28) & 0x3fff).toBe((SHEET.size + SHEET.edge * 2) * SHEET.layers)
  expect(readFileSync('tools/zombies/detail.py', 'utf8')).toContain(`N, EDGE = ${SHEET.size}, ${SHEET.edge}`)
  expect(readFileSync('ASSETS.md', 'utf8')).toContain(file)
})

it('slopes run on over the edge of a tile, layer by layer, and the edges between the layers are left out', () => {
  const s = { size: 4, edge: 2, layers: 2 },
    high = (s.size + s.edge * 2) * s.layers,
    rgba = new Uint8Array(s.size * high * 4).fill(99),
    put = (l: number, x: number, y: number, h: number) => {
      rgba[((l * 8 + 2 + y) * 4 + x) * 4] = h
    }
  for (let l = 0; l < 2; l++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) put(l, x, y, l ? 10 * y : 10 * x)
  const out = slopes(rgba, s),
    at = (l: number, x: number, y: number) => [...out.slice(((l * 4 + y) * 4 + x) * 4, ((l * 4 + y) * 4 + x) * 4 + 4)]
  expect(at(0, 1, 2)).toEqual([148, 128, 10, 255])
  expect(at(0, 3, 0)).toEqual([128 - 20, 128, 30, 255])
  expect(at(0, 0, 3)).toEqual([128 - 20, 128, 0, 255])
  expect(at(1, 2, 1)).toEqual([128, 148, 10, 255])
  expect(at(1, 2, 3)).toEqual([128, 128 - 20, 30, 255])
  expect(out).toHaveLength(4 * 4 * 2 * 4)
  const steep = new Uint8Array(rgba.length)
  for (let y = 0; y < high; y++) steep[(y * 4 + 2) * 4] = 255
  const o = slopes(steep, s)
  expect(o[4]).toBe(255)
  expect(o[12]).toBe(1) // no slope runs over
})

it('without the picture it is flat and not looked into, and it is off on low quality', () => {
  const t = plainSheet()
  expect([t.image.width, t.image.height, t.image.depth]).toEqual([1, 1, 1])
  const index = sourceOnOneLine('src/zombies/index.ts')
  expect(own).toContain('fineOn = { value: 0 }')
  expect(index).toContain("view.closeOn = ctx.quality !== 'low' view.fineOn.value = fine && view.closeOn ? 1 : 0")
  expect(index).toMatch(/void sheet\.then\( ?t => \{.*fine = true \}, e => console\.warn/)
  expect(index).not.toMatch(/await (sheet|readSheet)/)
  const all = index.slice(index.indexOf('Promise.all(['), index.indexOf('])', index.indexOf('Promise.all([')))
  expect(all).toContain('bodies.glb')
  expect(all).not.toContain('detail.webp')
})

it('it fades out before it ends, asks for no derivative inside a branch, and three still has the places where it goes in', () => {
  expect(FINE.near).toBeGreaterThan(1)
  expect(FINE.far).toBeGreaterThan(FINE.near + 1)
  expect(FINE.far).toBeLessThanOrEqual(5)
  expect(LAYERS).toContain('textureGrad(')
  expect(LAYERS).not.toMatch(/dFd[xy]|texture\(/) // both functions are called inside one
  const lit = THREE.ShaderLib.standard.fragmentShader,
    rough = lit.indexOf('#include <roughnessmap_fragment>'),
    maps = lit.indexOf('#include <normal_fragment_maps>')
  expect(rough).toBeGreaterThan(0)
  expect(maps).toBeGreaterThan(rough)
  expect(lit.indexOf('#include <lights_physical_fragment>')).toBeGreaterThan(maps)
  expect(own).toMatch(/replace\( ?'#include <normal_fragment_maps>'/)
  expect(THREE.ShaderChunk.aomap_fragment).toContain('float ambientOcclusion =')
  expect(THREE.ShaderLib.standard.fragmentShader).toContain('varying vec3 vViewPosition;')
})

it('only the breastplate of the diver is metal: no folds of cloth on it', () => {
  const { bodies } = JSON.parse(readFileSync('public/zombies/rig.json', 'utf8')) as { bodies: { name: string }[] }
  expect(STIFF).toHaveLength(bodies.length)
  expect(bodies.map((b, i) => [b.name, STIFF[i]] as const).filter(b => b[1] !== -1)).toEqual([['diver', PIECE.loose]])
})
