import { readFileSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { plainRig } from '../../src/zombies/fallback.ts'
import { BONES, readRig } from '../../src/zombies/motion.ts'
import { OUTFITS, PIECE, PIECES } from '../../src/zombies/outfits.ts'
import { Wounds } from '../../src/zombies/wounds.ts'
import { SHAPES } from '../../src/zombies/face.ts'
import { RIMS } from '../../src/zombies/skin.ts'
import { type Close, CLOSEST, FILM, filmAt, type Shown, View } from '../../src/zombies/view.ts'
import { files, sourceOnOneLine } from './stage.ts'

interface Gltf {
  meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number; material?: number }[] }[]
  accessors: { bufferView: number; count: number }[]
  bufferViews: { byteOffset: number }[]
  materials: Record<string, unknown>[]
  images: unknown[]
}
const open = (name: string) => {
  const file = readFileSync(`public/zombies/${name}`),
    n = file.readUInt32LE(12)
  return { file, g: JSON.parse(file.toString('utf8', 20, 20 + n)) as Gltf, start: 28 + n }
}
const whole = open('bodies.glb'),
  close = open('close.glb'),
  names = Object.keys(PIECE) as (keyof typeof PIECE)[]
function mesh({ file, g, start }: typeof close, name: string) {
  const p = g.meshes.find(m => m.name === name)!.primitives[0],
    from = (k: number) => start + g.bufferViews[g.accessors[k].bufferView].byteOffset,
    P = from(p.attributes.POSITION),
    N = from(p.attributes.NORMAL),
    J = from(p.attributes.JOINTS_0),
    K = from(p.attributes.WEIGHTS_0),
    I = from(p.indices)
  return {
    count: g.accessors[p.attributes.POSITION].count,
    material: p.material,
    corners: Array.from({ length: g.accessors[p.indices].count }, (_, i) => file.readUInt16LE(I + i * 2)),
    /** Its place to a hundredth of a millimetre: corners that lie there together are one. */
    at: (i: number) => [0, 4, 8].map(o => Math.round(file.readFloatLE(P + i * 12 + o) * 1e5)).join(),
    piece: (i: number) => file.readInt8(N + i * 4 + 3),
    normal: (i: number) => [0, 1, 2].map(o => file.readInt8(N + i * 4 + o)),
    bones: (i: number) => {
      const w = new Array<number>(BONES).fill(0)
      for (let k = 0; k < 4; k++) w[file.readUInt8(J + i * 4 + k)] += file.readUInt8(K + i * 4 + k)
      return w
    },
  }
}
/** Which places the corners of a mesh have, and which edges have a triangle on one side only. */
function rim(m: ReturnType<typeof mesh>) {
  const first = new Map<string, number>(),
    edges = new Map<string, number>()
  for (let i = 0; i < m.count; i++) if (!first.has(m.at(i))) first.set(m.at(i), i)
  for (let i = 0; i < m.corners.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const e = [m.at(m.corners[i + k]), m.at(m.corners[i + ((k + 1) % 3)])].sort().join(' ')
      edges.set(e, (edges.get(e) ?? 0) + 1)
    }
  return { first, open: [...edges].filter(e => e[1] === 1).map(e => e[0]) }
}

describe('the close version', () => {
  it('has a head with hands and a rest for every body, is small to load and has its row in ASSETS.md', () => {
    const { bodies } = files().rig
    expect(close.g.meshes.map(m => m.name)).toEqual(bodies.flatMap((_, b) => [`close${b}_near`, `close${b}_far`]))
    expect(close.g.materials).toHaveLength(bodies.length)
    expect(close.g.images).toHaveLength(bodies.length * 3)
    expect(statSync('public/zombies/close.glb').size).toBeLessThan(9e6)
    expect(readFileSync('ASSETS.md', 'utf8')).toContain('public/zombies/close.glb')
    let more = 0
    for (const b of bodies.keys()) {
      const near = mesh(close, `close${b}_near`),
        far = mesh(close, `close${b}_far`)
      expect(near.material).toBe(b)
      expect(far.material).toBeUndefined()
      more = Math.max(more, (near.corners.length + far.corners.length) / 3 - 10000)
    }
    expect(more * CLOSEST.most).toBeLessThan(105000)
  })

  it.each(files().rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: head and hands sit on the rest without a gap, a step in the light or a joint that opens',
    (_n, b) => {
      const near = mesh(close, `close${b}_near`),
        far = mesh(close, `close${b}_far`),
        A = rim(near),
        B = rim(far),
        both = [...A.first.keys()].filter(k => B.first.has(k)),
        cut = new Set(both),
        along = (list: string[]) => list.filter(e => e.split(' ').every(p => cut.has(p))).sort()
      expect(both.length).toBeGreaterThan(80)
      expect(along(B.open).length).toBeGreaterThan(60)
      const alone = along(A.open).filter(e => !B.open.includes(e))
      expect(along(B.open).filter(e => !A.open.includes(e))).toEqual([])
      expect(alone.length).toBeLessThanOrEqual(b === 4 ? 2 : 0) // under the cuffs of the diver the tool has taken the skin away, so a hand ends there
      for (const k of both) {
        const i = A.first.get(k)!,
          j = B.first.get(k)!,
          v = near.bones(i),
          w = far.bones(j)
        for (let q = 0; q < BONES; q++) expect(Math.abs(v[q] - w[q])).toBeLessThanOrEqual(2)
      }
      // Every corner of the rest that lies on the cut finds one of the head with the same normal.
      const lit = new Map<string, number[][]>()
      for (let i = 0; i < near.count; i++)
        if (cut.has(near.at(i))) lit.set(near.at(i), [...(lit.get(near.at(i)) ?? []), near.normal(i)])
      let off = 0
      for (let j = 0; j < far.count; j++)
        if (cut.has(far.at(j))) {
          const n = far.normal(j)
          if (!lit.get(far.at(j))!.some(m => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.96 * 127 * 127)) off++
        }
      expect(off).toBeLessThan(both.length * 0.1)
    },
  )

  it.each(files().rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: it wears what the others wear, and what an outfit takes away comes off whole',
    (_n, b) => {
      const count = (list: ReturnType<typeof mesh>[]) => {
        const all = new Array<number>(PIECES).fill(0)
        for (const m of list)
          for (let i = 0; i < m.corners.length; i += 3) {
            const q = m.piece(m.corners[i])
            expect(m.piece(m.corners[i + 1])).toBe(q)
            expect(m.piece(m.corners[i + 2])).toBe(q)
            all[q]++
          }
        return all.map(n => n > 0)
      }
      const all = count([mesh(close, `close${b}_near`), mesh(close, `close${b}_far`)])
      expect(all).toEqual(count([mesh(whole, `body${b}_0`)]))
      for (const o of OUTFITS[b]) for (const p of names) if (o.off.includes(p)) expect(all[PIECE[p]]).toBe(true)
    },
  )
})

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
/** Who is in the picture and in the shadows, as slot:version. */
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
    expect(seen).toEqual(['0:0', '1:far', '1:near', '3:far', '3:near', '4:far', '4:near', '5:0']) // the third stands behind the camera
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
    } // coat and trousers are drawn with the ordinary material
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
    expect(lists(fresh, at).seen).toEqual(['0:0', '1:0', '8:far', '8:near']) // the row of nobody: a point that brings shader and maps there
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
    const end = width * 4 - RIMS * 8 // one signed plane and centre per limb follow the face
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
      .exec(readFileSync('src/zombies/view.ts', 'utf8'))!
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
