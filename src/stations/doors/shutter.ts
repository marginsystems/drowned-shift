import * as THREE from 'three'
import { clamp, Kit, mix, noise, pipe, type Geo, type V3 } from '../build.ts'
import type { Look } from '../materials.ts'
import { link, LINK } from './link.ts'
import { DOORS, LEFT, type Leaf, type Size } from './travel.ts'

const GREEN = 0x4f6f63,
  DARK = 0x39443f

function housing(look: Look, { w, h }: Size, z: number): THREE.Object3D {
  const frame = new Kit()
  for (const s of [-1, 1]) {
    frame
      .box('steel', 0.014, h + 0.1, 0.09, { at: [s * (w / 2 + 0.06), h / 2 + 0.05, z + 0.05], shade: 0.8 })
      .box('steel', 0.07, h + 0.1, 0.008, { at: [s * (w / 2 + 0.03), h / 2 + 0.05, z + 0.097], shade: 0.9 })
    frame.box('steel', 0.09, h + 0.1, 0.008, { at: [s * (w / 2 + 0.1), h / 2 + 0.05, z + 0.006], shade: 0.7 })
    for (let y = 0.3; y < h; y += 0.55) frame.bolt(s * (w / 2 + 0.11), y, z + 0.01)
    frame.box('paint', 0.03, 0.44, 0.42, { at: [s * (w / 2 + 0.13), h + 0.2, z + 0.21], color: DARK, bevel: 0.006 })
  }
  const hood = 0.4
  frame
    .box('paint', w + 0.24, 0.012, hood, { at: [0, h + 0.4, z + hood / 2], color: GREEN, rust: 0.14 })
    .box('paint', w + 0.24, 0.3, 0.012, { at: [0, h + 0.26, z + hood], color: GREEN, rust: 0.14 })
  frame
    .box('paint', w + 0.24, 0.1, 0.012, {
      at: [0, h + 0.07, z + hood - 0.045],
      rot: [0.75, 0, 0],
      color: GREEN,
      shade: 0.8,
    })
    .box('paint', w + 0.24, 0.012, 0.2, { at: [0, h + 0.035, z + hood - 0.17], color: GREEN, shade: 0.5 })
  frame.rod('steel', 0.12, w + 0.2, { at: [0, h + 0.2, z + 0.17], rot: [0, 0, Math.PI / 2], shade: 0.5 })
  frame.rod('steel', 0.1, 0.03, { at: [w / 2 + 0.17, h + 0.2, z + 0.2], rot: [0, 0, Math.PI / 2], seg: 20 })
  return frame.mesh(look, 'shutter')
}

interface Curtain {
  mesh: THREE.Mesh
  roll(rise: number): void
}

function createCurtain(look: Look, { w, h }: Size, z: number): Curtain {
  const pitch = 0.095,
    slats = Math.ceil(h / pitch) + 1,
    prof: V3[] = [
      [0, 0, 0],
      [0.012, 0.016, 0.8],
      [0.045, 0.024, 0],
      [0.078, 0.016, -0.8],
      [0.09, 0, 0],
    ]
  const kit = { p: [] as number[], n: [] as number[], uv: [] as number[], i: [] as number[], c: [] as number[] },
    xs = 5,
    c = new THREE.Color(GREEN)
  for (let s = 0; s < slats; s++)
    prof.forEach(([y, d, tilt], r) => {
      for (let x = 0; x < xs; x++) {
        const px = (x / (xs - 1) - 0.5) * (w + 0.09),
          dent = Math.max(0, 1 - Math.hypot(px + w * 0.22, s * pitch - 0.7) / 0.45) * 0.03,
          shade = (r === 0 || r === 4 ? 0.42 : 1) * (0.86 + noise(s * 3.3) * 0.2) * mix(0.62, 1, clamp(s / 6))
        kit.p.push(px, s * pitch + y, z + 0.045 + d - dent)
        kit.n.push(0, tilt * 0.6, 0.8)
        kit.uv.push(px * 0.7 + noise(s) * 0.02, (s * pitch + y) * 0.7)
        kit.c.push(c.r * shade, c.g * shade, c.b * shade)
        if (x && (s || r)) {
          const q = kit.p.length / 3 - 1
          kit.i.push(q - 1 - xs, q - xs, q, q - 1 - xs, q, q - 1)
        }
      }
    })
  const k2 = new Kit()
  k2.add('paint', kit, { rust: 0.16 })
  const g = k2.geometry(),
    rest = Float32Array.from(g.getAttribute('position').array),
    at = g.getAttribute('position') as THREE.BufferAttribute
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, z), h)
  const curtain = new THREE.Mesh(g, look.own('curtain', { side: THREE.DoubleSide }))
  curtain.castShadow = curtain.receiveShadow = true
  return {
    mesh: curtain,
    roll(rise) {
      const a = at.array as Float32Array
      for (let i = 0; i < a.length; i += 3) {
        const y = rest[i + 1] + rise,
          over = y - h - 0.12
        a[i + 1] = over > 0 ? h + 0.12 + Math.min(over, 0.1) : y
        a[i + 2] = over > 0 ? z + 0.09 : rest[i + 2]
      }
      at.needsUpdate = true
    },
  }
}

function bottomBar(look: Look, w: number, z: number): THREE.Object3D {
  const bar = new Kit()
  bar
    .box('steel', w + 0.08, 0.09, 0.035, { at: [0, 0.045, z + 0.055] })
    .box('plain', w + 0.08, 0.02, 0.06, { at: [0, 0.01, z + 0.055], color: 0x101213, rough: 0.7 })
  for (const s of [-1, 1])
    bar.add(
      'steel',
      pipe(
        [
          [s * 0.5 - 0.07, 0.05, z + 0.07],
          [s * 0.5 - 0.06, 0.06, z + 0.13],
          [s * 0.5 + 0.06, 0.06, z + 0.13],
          [s * 0.5 + 0.07, 0.05, z + 0.07],
        ],
        0.008,
        6,
      ),
      {},
    )
  return bar.mesh(look, 'shutter-bar')
}

interface HandChain {
  mesh: THREE.InstancedMesh
  run(way: number, t: number): void
}

function flatStone(): Geo {
  const eight = new THREE.OctahedronGeometry(1).getAttribute('position'),
    [X, Y, Z] = [0.0118, 0.0188, 0.0028]
  return {
    p: Array.from(eight.array, (x, i) => x * [X, Y, Z][i % 3]),
    n: Array.from({ length: eight.count }, (_, i) => {
      const f = i - (i % 3),
        s = (a: number) => Math.sign(eight.array[f * 3 + a] + eight.array[f * 3 + 3 + a] + eight.array[f * 3 + 6 + a]),
        l = Math.hypot(1 / X, 1 / Y, 1 / Z)
      return [s(0) / X / l, s(1) / Y / l, s(2) / Z / l]
    }).flat(),
    uv: new Array<number>(eight.count * 2).fill(0),
    i: Array.from({ length: eight.count }, (_, i) => i),
  }
}

function createHandChain(look: Look, { w, h }: Size, z: number): HandChain {
  const one = new Kit()
  one.add('steel', link())
  const loop = 1.75,
    { step } = LINK,
    many = Math.floor((loop * 2) / step / 2) * 2,
    chain = new THREE.InstancedMesh(one.geometry(), look.own('hand-chain'), many)

  chain.castShadow = true
  chain.frustumCulled = false
  look.solid.ease(
    chain,
    new Kit().add('steel', flatStone()).geometry(),
    new THREE.Sphere(new THREE.Vector3(w / 2 + 0.2, h + 0.2 - loop / 2, z + 0.2), loop / 2),
  )
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    p = new THREE.Vector3(),
    s1 = new THREE.Vector3(1, 1, 1),
    cx = w / 2 + 0.2,
    top = h + 0.2,
    cz = z + 0.2
  const run = (way: number, t: number) => {
    for (let i = 0; i < many; i++) {
      const u = ((i * step + way) % (many * step)) / (many * step),
        down = u < 0.5,
        along = down ? u * 2 : 2 - u * 2,
        turn = Math.min(1, (1 - along) * 12, along * 40)
      const swing = Math.sin(t * 1.3 + 1) * 0.004 * along * along
      p.set(cx + swing, top - along * loop, cz + (down ? 1 : -1) * 0.09 * Math.sqrt(turn))
      m.compose(p, q.setFromEuler(e.set(0, i % 2 ? Math.PI / 2 : 0, 0)), s1)
      chain.setMatrixAt(i, m)
    }
    chain.instanceMatrix.needsUpdate = true
  }
  return { mesh: chain, run }
}

export function createShutter(look: Look, root: THREE.Group, size: Size, z: number): Leaf {
  const box = housing(look, size, z)
  root.add(box)
  const curtain = createCurtain(look, size, z)
  root.add(curtain.mesh)
  const bar = bottomBar(look, size.w, z)
  root.add(bar)
  const chain = createHandChain(look, size, z)
  root.add(chain.mesh)
  chain.run(0, 0)
  let shown = -1
  return {
    kind: 'shutter',
    group: bar,
    set(k, t) {
      const hit = t - DOORS.shutter
      box.position.y = hit > 0 && hit < 0.6 ? 0.006 * Math.sin(hit * 55) * Math.exp(-hit * 9) : 0
      if (k === shown) return
      const rise = k * (size.h - LEFT)
      curtain.roll(rise)
      bar.position.y = rise
      chain.run(k * 6, t)
      shown = k
    },
  }
}
