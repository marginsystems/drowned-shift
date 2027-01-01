import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BONES } from '../../../src/zombies/bones.ts'
import { SHAPES } from '../../../src/zombies/face.ts'
import { plainRig } from '../../../src/zombies/fallback.ts'
import type { Close } from '../../../src/zombies/files.ts'
import { readRig } from '../../../src/zombies/motion.ts'
import { RIMS } from '../../../src/zombies/skin.ts'
import { View } from '../../../src/zombies/view.ts'
import { CLOSEST } from '../../../src/zombies/view/closest.ts'
import type { Shown } from '../../../src/zombies/view/shown.ts'
import { FILM, filmAt } from '../../../src/zombies/view/water.ts'
import { Wounds } from '../../../src/zombies/wounds.ts'
import { sourceOnOneLine } from '../stage.ts'

type Mesh = THREE.Mesh<THREE.InstancedBufferGeometry>

const rig = readRig(plainRig),
  body = () => {
    const g = new THREE.BufferGeometry()
    for (const [name, n] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['skinIndex', 4],
      ['skinWeight', 4],
    ] as const)
      g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(n * 3), n))
    g.setIndex([0, 1, 2])
    return g
  }

const meshes = (v: View) => {
  const out: Mesh[] = []
  v.group.traverse(o => {
    if ((o as Mesh).isMesh) out.push(o as Mesh)
  })
  return out
}

const past = (v: View) => {
  for (const m of meshes(v))
    for (let i = 0; i < 40; i++) {
      ;(m.onAfterShadow as () => void)()
      ;(m.onAfterRender as () => void)()
    }
}

function ready(close = true) {
  const material = new THREE.MeshStandardMaterial(),
    v = new View(rig, [[0, 1, 2].map(() => ({ geometry: body(), material }))], 8)
  v.closeOn = true
  if (close) v.refine([{ near: body(), far: body(), material: new THREE.MeshStandardMaterial() } satisfies Close])
  past(v)
  return v
}

function one(x: number, z: number): Shown {
  const wp = Float32Array.from(rig.bodies[0].rest),
    wq = new Float32Array(BONES * 4)
  for (let i = 0; i < BONES; i++) {
    wq[i * 4 + 3] = 1
    wp[i * 3] += x
    wp[i * 3 + 2] += z
  }
  return {
    body: 0,
    wp,
    wq,
    pp: wp.slice(),
    pq: wq.slice(),
    size: 1,
    gone: new Float32Array(BONES),
    wounds: new Wounds(),
    fade: 0,
    seed: Math.abs(x * 0.137 + z * 0.0713) % 1,
    wet: 0,
    moon: 0,
    outfit: 0,
  }
}

const eye = (() => {
  const c = new THREE.PerspectiveCamera(78, 1.6, 0.03, 200)
  c.position.set(0, 1.2, 0)
  c.updateMatrixWorld()
  return c
})()

function lists(v: View, z: Shown[], from: THREE.Camera = eye) {
  v.frame(z, 1, from, 9, 0)
  const out: string[] = [],
    dark: string[] = []
  for (const m of meshes(v))
    if (m.visible) {
      ;(m.onBeforeRender as unknown as (r: null, s: null, c: THREE.Camera) => void)(
        null,
        null,
        m.castShadow ? new THREE.PerspectiveCamera() : from,
      )
      for (let i = 0; i < m.geometry.instanceCount; i++)
        (m.castShadow ? dark : out).push(
          `${Math.round(m.geometry.getAttribute('one').getX(i))}:${m.name.split('-')[2]}`,
        )
    }
  return { seen: out.sort(), dark: dark.sort() }
}

describe('who is drawn close', () => {
  it('the nearest three in view, as two parts, and nobody else', () => {
    const at = [one(0, -3), one(0.4, -1.6), one(0, 1.5), one(-0.5, -2.2), one(0.2, -2.6), one(0, -8)],
      { seen } = lists(ready(), at)
    expect(seen).toEqual(['0:0', '1:far', '1:near', '3:far', '3:near', '4:far', '4:near', '5:0'])
  })

  it('water runs down those three alone, on both of their parts alike, and it is gone before the close version is', () => {
    const v = ready(),
      at = [one(0, -3), one(0.4, -1.6), one(-0.5, -2.2), one(0.2, -2.6), one(0, -8)]
    lists(v, at)
    const film = new Map<string, number>()
    for (const m of meshes(v))
      if (m.visible)
        for (let i = 0; i < m.geometry.instanceCount; i++) {
          const x = m.geometry.getAttribute('one').getX(i),
            row = Math.round(x)
          film.set(`${row}:${m.name.split('-')[2]}`, x - row)
          expect(x - row).toBeGreaterThanOrEqual(0)
          expect(x - row).toBeLessThan(0.45)
        }
    for (const s of [1, 2, 3]) {
      expect(film.get(`${s}:near`)).toBeGreaterThan(0.1)
      expect(film.get(`${s}:far`)).toBe(film.get(`${s}:near`))
    }
    for (const [k, x] of film) if (!/near|far/.test(k)) expect([k, x]).toEqual([k, 0])
    expect(FILM.far).toBeLessThan(CLOSEST.within)
    expect(filmAt(FILM.far)).toBe(0)
    expect(filmAt(CLOSEST.within)).toBe(0)
    expect(filmAt(FILM.near)).toBe(1)
    expect(filmAt(0)).toBe(1)
    for (let d = 0; d < 5; d += 0.02) expect(Math.abs(filmAt(d) - filmAt(d + 0.02))).toBeLessThan(0.04)
  })

  it('shadows and mirror stay as they are, and so does the picture without the file, on low quality and until the graphics card has it', () => {
    const at = [one(0, -2), one(0.4, -3)],
      plain = lists(ready(false), at)
    expect(plain.seen).toEqual(['0:0', '1:0'])
    expect(lists(ready(), at).dark).toEqual(plain.dark)
    const low = ready()
    low.closeOn = false
    expect(lists(low, at)).toEqual(plain)
    const fresh = ready(false)
    fresh.refine([{ near: body(), far: body(), material: new THREE.MeshStandardMaterial() }])
    expect(lists(fresh, at).seen).toEqual(['0:0', '1:0', '8:far', '8:near'])
    past(fresh)
    expect(lists(fresh, at).seen).toEqual(['0:far', '0:near', '1:far', '1:near'])
  })

  it('on low quality nothing of it goes to the graphics card', () => {
    const v = ready(false),
      map = new THREE.Texture(),
      whole = new THREE.Texture(),
      gone: string[] = []
    map.addEventListener('dispose', () => gone.push('close'))
    whole.addEventListener('dispose', () => gone.push('whole'))
    v.closeOn = false
    v.refine([{ near: body(), far: body(), material: new THREE.MeshStandardMaterial({ map }) }])
    v.mats[0].map = whole
    v.frame([], 1, eye, 5, 0)
    expect(meshes(v).filter(m => m.visible && /near|far/.test(m.name))).toHaveLength(0)
    v.free()
    expect(gone).toEqual(['close'])
    expect(sourceOnOneLine('src/zombies/index.ts')).toMatch(
      /bus\.on\('quality', .*ctx\.quality === 'low'\) seen\.free\(\)/,
    )
  })

  it('what counts is how large it is in the picture: a narrow view takes it from further off, a wide one only from nearer', () => {
    const at = (fov: number, d: number) => {
      const c = new THREE.PerspectiveCamera(fov, 1.6, 0.03, 200)
      c.position.set(0, 1.2, 0)
      c.updateMatrixWorld()
      return lists(ready(), [one(0, -d)], c).seen.filter(x => x.endsWith('near')).length
    }
    for (const [fov, d] of [
      [60, 4.9],
      [78, 3.5],
      [100, 2.3],
    ])
      expect([fov, d, at(fov, d)]).toEqual([fov, d, 1])
    for (const [fov, d] of [
      [60, 5.3],
      [78, 3.8],
      [100, 2.7],
    ])
      expect([fov, d, at(fov, d)]).toEqual([fov, d, 0])
  })

  it('only the close head has shapes in its shader, and a picture between two steps shows a face between the two', () => {
    const v = ready(),
      z = one(0, -2)
    z.face = { was: new Float32Array(SHAPES.length), now: new Float32Array(SHAPES.length).map((_, k) => (k + 1) / 10) }
    const text = (m: THREE.Material, lib: THREE.ShaderLibShader) => {
      const s = {
        vertexShader: lib.vertexShader,
        fragmentShader: lib.fragmentShader,
        uniforms: {} as Record<string, THREE.IUniform>,
      }
      m.onBeforeCompile(s as never, null as never)
      return s
    }
    const near = meshes(v).find(m => m.name.endsWith('near'))!,
      s = text(near.material as THREE.Material, THREE.ShaderLib.standard)
    expect(s.vertexShader).toContain('shape(posed, posedN); pose(')
    for (const m of meshes(v)) {
      expect(text(m.customDepthMaterial!, THREE.ShaderLib.depth).vertexShader).not.toContain('faceMap')
      if (m.material !== near.material)
        expect(text(m.material as THREE.Material, THREE.ShaderLib.standard).vertexShader).not.toContain('faceMap')
    }
    v.frame([z], 0.25, eye, 9, 0)
    const { data, width } = (s.uniforms.boneMap.value as THREE.DataTexture).image
    const end = width * 4 - RIMS * 8
    const weights = Array.from(data as Float32Array).slice(end - SHAPES.length, end)
    weights.forEach((w, k) => expect(w).toBeCloseTo((k + 1) / 40, 5))
  })

  it('nobody flickers at the distance where it begins, nor when two are equally near', () => {
    const v = ready(),
      seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const s = lists(v, [one(0, -CLOSEST.within + (i % 2 ? 0.05 : -0.05))]).seen.join()
      if (i > 1) seen.add(s)
    }
    expect(seen.size).toBe(1)
    const w = ready(),
      who = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const k = i % 2 ? 0.02 : -0.02
      who.add(lists(w, [one(0, -1), one(0.3, -1.4), one(-0.4, -2 + k), one(0.4, -2 - k)]).seen.join())
    }
    expect(who.size).toBe(1)
  })

  it('its hair has soft edges, and the noise of a compressed map is not thin flesh', () => {
    const v = ready()
    expect(v.mats[0].alphaToCoverage).toBe(false)
    expect(v.mats[v.mats.length - 1].alphaToCoverage).toBe(true)
    const [, k, less] = /saturate\(texelRoughness\.b \* ([\d.]+) - ([\d.]+)\)/
      .exec(readFileSync('src/zombies/view/fragment.ts', 'utf8'))!
      .map(Number)
    expect((25 / 255) * k - less).toBeLessThan(0)
    expect(0.4 * k - less).toBeCloseTo(1, 2)
  })

  it('it is for the bodies that are shown, or not at all: a game that fell back to the plain body stays as it is', () => {
    const v = ready(false),
      meshes = v.group.children.length,
      mats = v.mats.length,
      c = (): Close => ({ near: body(), far: body(), material: new THREE.MeshStandardMaterial() })
    expect(() => v.refine([c(), c()])).toThrow(/2 close versions for 1 bod/)
    expect(v.group.children).toHaveLength(meshes)
    expect(v.mats).toHaveLength(mats)
    expect(sourceOnOneLine('src/zombies/index.ts')).toMatch(
      /catch \(e\) \{.*plainBody\(\), sim\.shown\.length\) whole = 0 \}/,
    )
  })

  it('nobody waits for the file, and without it the game goes on', () => {
    const index = sourceOnOneLine('src/zombies/index.ts'),
      all = index.slice(index.indexOf('Promise.all(['), index.indexOf('])', index.indexOf('Promise.all([')))
    expect(all).not.toContain('close.glb')
    expect(index).toContain('close.catch(() => {})')
    expect(index).not.toMatch(/await close/)
    expect(index).toMatch(/void close \.then\(.*\) \.catch\(e => console\.warn/)
  })
})
