// Where the holes are, which wounds a hit leaves, and that all of it is only for the eye.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B, BONES } from '../../src/zombies/motion.ts'
import { PIECE, worn } from '../../src/zombies/outfits.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { Swings, SWINGS } from '../../src/zombies/swing.ts'
import { met, type Skin } from '../../src/zombies/skin.ts'
import { WOUND, WOUNDS } from '../../src/zombies/tuning.ts'
import { type Shown, View } from '../../src/zombies/view.ts'
import { EACH, GRID, Kind, Wounds } from '../../src/zombies/wounds.ts'
import { files, stage } from './stage.ts'

const file = readFileSync('public/zombies/bodies.glb'),
  head = file.readUInt32LE(12),
  start = 28 + head
const g = JSON.parse(file.toString('utf8', 20, 20 + head)) as {
  meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]
  accessors: { bufferView: number; count: number }[]
  bufferViews: { byteOffset: number }[]
}
function body(b: number) {
  const p = g.meshes.find(m => m.name === `body${b}_0`)!.primitives[0],
    n = g.accessors[p.attributes.POSITION].count,
    from = (k: number) => start + g.bufferViews[g.accessors[k].bufferView].byteOffset,
    geometry = new THREE.BufferGeometry()
  const P = new Float32Array(n * 3),
    J = new Uint8Array(n * 4),
    W = new Uint8Array(n * 4),
    K = new Int8Array(n * 4),
    I = new Uint16Array(g.accessors[p.indices].count),
    at = {
      P: from(p.attributes.POSITION),
      J: from(p.attributes.JOINTS_0),
      W: from(p.attributes.WEIGHTS_0),
      K: from(p.attributes._PART),
      I: from(p.indices),
    }
  for (let i = 0; i < n * 3; i++) P[i] = file.readFloatLE(at.P + i * 4)
  for (let i = 0; i < n * 4; i++) {
    J[i] = file[at.J + i]
    W[i] = file[at.W + i]
    K[i] = file.readInt8(at.K + i)
  }
  for (let i = 0; i < I.length; i++) I[i] = file.readUInt16LE(at.I + i * 2)
  geometry.setAttribute('position', new THREE.BufferAttribute(P, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(P, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true))
  geometry.setAttribute('_part', new THREE.BufferAttribute(K, 4))
  geometry.setIndex(new THREE.BufferAttribute(I, 1))
  return geometry
}
const { rig } = files(),
  bodies = rig.bodies.map((_, b) => body(b)),
  camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 60)
const view = () =>
  new View(
    rig,
    bodies.map(geometry => [{ geometry, material: new THREE.MeshStandardMaterial() }]),
    24,
  )
/** The bones as they are drawn, and what follows them in the picture. */
const drawn = (v: View) => v as unknown as { data: Float32Array; map: THREE.DataTexture }
const B_TEXELS = (BONES + SWINGS) * 2 // the bones, and what hangs on them
const X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  Q = new THREE.Quaternion()

/** Slow and simple, and with nothing of skin.ts: every triangle of a body as it is drawn, and the first one that a shot meets from the front. */
function posed(b: number, d: Float32Array, row: number) {
  const at = bodies[b].attributes,
    n = at.position.count,
    out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    X.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const w = at.skinWeight.getComponent(i, k),
        o = row + at.skinIndex.getComponent(i, k) * 8
      if (w > 0)
        X.addScaledVector(
          Y.fromBufferAttribute(at.position as THREE.BufferAttribute, i)
            .multiplyScalar(d[o + 7])
            .applyQuaternion(Q.set(d[o], d[o + 1], d[o + 2], d[o + 3]))
            .add(new THREE.Vector3(d[o + 4], d[o + 5], d[o + 6])),
          w,
        )
    }
    X.toArray(out, i * 3)
  }
  return out
}
function entry(b: number, at: Float32Array, from: THREE.Vector3, dir: THREE.Vector3, outfit = 0) {
  const wear = worn(b, outfit).texels
  const I = bodies[b].index!,
    P = bodies[b].attributes.position as THREE.BufferAttribute,
    kind = bodies[b].attributes._part,
    ray = new THREE.Ray(from, dir),
    tri = [0, 1, 2].map(() => new THREE.Vector3())
  let near = 9,
    found: THREE.Vector3 | null = null
  for (let t = 0; t < I.count; t += 3) {
    const c = [0, 1, 2].map(k => I.getX(t + k)),
      piece = kind.getW(c[0])
    if (piece === PIECE.hair || piece === PIECE.weed || wear[piece * 4 + 3] < 0) continue
    tri.forEach((v, k) => v.fromArray(at, c[k] * 3))
    const p = ray.intersectTriangle(tri[0], tri[1], tri[2], true, X)
    if (!p) continue
    const far = p.distanceTo(from)
    if (far >= near) continue
    near = far
    const w = THREE.Triangle.getBarycoord(p, tri[0], tri[1], tri[2], Y)!
    found = new THREE.Vector3()
    c.forEach((i, k) => found!.addScaledVector(new THREE.Vector3().fromBufferAttribute(P, i), w.getComponent(k)))
  }
  return found
}
function hunter(o: Parameters<typeof stage>[0] = {}) {
  const s = stage({ boards: 0, ...o })
  s.spawn('w1', 'walk', 1e6)
  const z = s.sim.list[0]
  for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
  s.run(0.8)
  expect(z.alive).toBe(true)
  z.full = 100
  return { s, z }
}
type S = ReturnType<typeof stage>
function shoot(s: S, z: Drowned, bone: number, side: number, damage = 10, by: 'gun' | 'melee' | 'blast' = 'gun') {
  const to = new THREE.Vector3().fromArray(z.wp, bone * 3),
    a = z.yaw + Math.PI + side,
    from = to.clone().add(new THREE.Vector3(Math.sin(a) * 2, 0.1, Math.cos(a) * 2)),
    dir = to.clone().sub(from).normalize(),
    hit = s.sim.ray(from, dir, 5).find(h => h.id === z.id)!
  s.sim.damage(hit, damage, { weapon: 'x', dir, push: 1, by })
  return { from, dir, hit }
}
const texel = (z: Drowned, k: number, i: number) => new THREE.Vector4().fromArray(z.wounds.seen, (k * EACH + i) * 4)

describe('where the holes are', () => {
  it('on each body nine in ten lie within a centimetre of where the shot meets what one sees', () => {
    const s = stage({ boards: 0 }),
      v = view(),
      d = drawn(v).data,
      wide = d.length / 25,
      good = new Map<number, [number, number]>()
    for (let i = 0; i < 6; i++) {
      s.spawn('w1', 'walk', 1e6)
      s.run(3)
    }
    s.run(6)
    let n = 0
    for (let round = 0; round < 10; round++) {
      s.run(0.37)
      for (const [slot, z] of s.sim.list.entries()) {
        if (z.state === 'gone') continue
        z.wounds.clear()
        const shots = [0, 1, 2].map(k =>
          shoot(s, z, [B.spine2, B.head, B.thighL, B.calfR, B.armR, B.spine1][(round + k * 2) % 6], (n++ * 2.4) % 6.28),
        )
        z.pp.set(z.wp)
        z.pq.set(z.wq)
        z.swings.pq.set(z.swings.wq)
        while (z.wounds.fresh) v.frame(s.sim.list, 1, camera, 4, s.ctx.now)
        const at = posed(z.body, d, slot * wide),
          [ok, all] = good.get(z.body) ?? [0, 0]
        let fine = 0,
          met = 0
        shots.forEach((o, k) => {
          const p = entry(z.body, at, o.from, o.dir, z.outfit)
          if (!p) return
          met++
          const e = p.sub(X.copy(texel(z, k, 0) as unknown as THREE.Vector3)),
            way = texel(z, k, 1),
            t = e.x * way.x + e.y * way.y + e.z * way.z
          if (Math.hypot(e.x - way.x * t, e.y - way.y * t, e.z - way.z * t) < 0.01 && t > -0.2 && t < 0.14) fine++
        })
        good.set(z.body, [ok + fine, all + met])
      }
    }
    expect(good.size).toBeGreaterThan(3)
    for (const [b, [ok, all]] of good) {
      expect(all, `body ${b}`).toBeGreaterThan(15)
      expect(ok / all, `body ${b}`).toBeGreaterThan(0.9)
    }
  })
})

describe('what a hit leaves', () => {
  it('a light shot goes in, a hard one also comes out on the other side', () => {
    const { s, z } = hunter()
    shoot(s, z, B.spine2, 0, 10)
    expect(z.wounds.count).toBe(1)
    expect(Math.floor(texel(z, 0, 1).w)).toBe(Kind.In)
    shoot(s, z, B.spine2, 0, 100 * WOUND.through + 1)
    expect(z.wounds.count).toBe(3)
    expect(Math.floor(texel(z, 2, 1).w)).toBe(Kind.Out)
    const into = texel(z, 1, 1),
      out = texel(z, 2, 1),
      apart = texel(z, 2, 0).sub(texel(z, 1, 0))
    expect(into.x * out.x + into.y * out.y + into.z * out.z).toBeLessThan(-0.99)
    expect(apart.x * into.x + apart.y * into.y + apart.z * into.z).toBeGreaterThan(0.1)
    expect(texel(z, 2, 0).w).toBeGreaterThan(texel(z, 1, 0).w)
  })
  it('the shot that kills comes out too, however light it was', () => {
    const { s, z } = hunter()
    z.health = 5
    shoot(s, z, B.spine2, 0, 10)
    expect(z.alive).toBe(false)
    expect(z.wounds.count).toBe(2)
    expect(Math.floor(texel(z, 1, 1).w)).toBe(Kind.Out)
  })
  it('a blade cuts, never twice in one place, and a blast tears the side that faces it', () => {
    const { s, z } = hunter()
    shoot(s, z, B.spine2, 0, 10, 'melee')
    shoot(s, z, B.spine2, 0, 10, 'melee')
    expect([0, 1].map(k => Math.floor(texel(z, k, 1).w))).toEqual([Kind.Cut, Kind.Cut])
    expect(
      texel(z, 0, 0)
        .sub(texel(z, 1, 0))
        .length(),
    ).toBeGreaterThan(0.004)
    z.wounds.clear()
    shoot(s, z, B.spine2, 0, 10, 'blast')
    expect(z.wounds.count).toBeGreaterThan(0)
    expect(z.wounds.count).toBeLessThanOrEqual(WOUND.places)
    for (let k = 0; k < z.wounds.count; k++) expect(Math.floor(texel(z, k, 1).w)).toBe(Kind.Torn)
  })
  it('a shell leaves a hole for its other pellets as well, only so many, and one that is hit by nearly all of it can lose an arm', () => {
    // Keep this pattern on the torso. An arm that crosses in front can break from its own direct hit, even from a partial shell.
    const shell = (z: Drowned, s: S, n: number, damage: number) => {
      const point = new THREE.Vector3().fromArray(z.wp, B.spine2 * 3),
        a = z.yaw + Math.PI,
        dir = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))
      const hit = { id: z.id, point, part: 'torso' as const, normal: dir.clone().negate(), distance: 2 }
      s.sim.damage(hit, damage, {
        weapon: 'pump',
        dir,
        push: 1,
        by: 'gun',
        also: Array.from({ length: n }, (_, i) =>
          point.clone().add(new THREE.Vector3(Math.sin(i * 2.4) * 0.08, Math.cos(i * 2.4) * 0.08, 0)),
        ),
      })
    }
    const one = hunter()
    shell(one.z, one.s, 2, 10)
    expect(one.z.wounds.count).toBe(3)
    const all = hunter()
    shell(all.z, all.s, 9, 10)
    expect(all.z.wounds.count).toBe(1 + WOUND.pellets)
    expect(all.z.gone.some(g => g)).toBe(false)
    let lost = 0
    for (let seed = 1; seed <= 12; seed++) {
      const { s, z } = hunter({ seed })
      z.health = 5
      shell(z, s, 9, 200)
      expect(z.alive).toBe(false)
      if (z.gone[B.foreL] || z.gone[B.foreR]) lost++
      expect(z.gone[B.head]).toBeFalsy()
    }
    expect(lost).toBeGreaterThan(1)
    expect(lost).toBeLessThan(11)
    for (let seed = 1; seed <= 6; seed++) {
      const { s, z } = hunter({ seed })
      z.health = 5
      shell(z, s, WOUND.whole - 1, 200)
      expect(z.gone.some(g => g)).toBe(false)
    }
  })
  it('keeps the individual trajectory of each pellet even when the aim vector is reused', () => {
    const { s, z } = hunter(),
      bone = B.spine2,
      target = new THREE.Vector3().fromArray(z.wp, 3 * bone)
    const dir = new THREE.Vector3(0, 0, -1)
    const rays = [-0.075, 0.075].map(x => new THREE.Vector3(x, 0, -1).normalize())
    const pellets = rays.map(r => {
      const hit = s.sim.ray(target.clone().addScaledVector(r, -2), r.clone(), 4).find(h => h.id === z.id)!
      return { hit, damage: 4 }
    })
    s.sim.damage(pellets[0].hit, 8, { weapon: 'pump', dir, push: 1, by: 'gun', also: [pellets[1].hit.point], pellets })
    expect(z.wounds.count).toBe(2)
    pellets.forEach(({ hit }, i) => {
      const b = (hit as typeof hit & { bone: number }).bone
      Q.fromArray(z.wq, 4 * b)
      const path = new THREE.Vector3().fromArray(z.wounds.data, EACH * 4 * i + 4).applyQuaternion(Q)
      expect(path.distanceTo(rays[i])).toBeLessThan(1e-5)
    })
  })
  it('the oldest makes room, and one that comes new from the pool has none', () => {
    const { s, z } = hunter()
    for (let i = 0; i < WOUNDS; i++) {
      shoot(s, z, B.spine2, i)
      expect(z.wounds.count).toBe(i + 1)
      for (let k = 0; k < WOUNDS; k++) expect(texel(z, k, 0).w > 0).toBe(k <= i)
    } // the shader stops at the first that is empty
    const old = [...z.wounds.data],
      stride = EACH * 4
    shoot(s, z, B.head, 0.5)
    expect(z.wounds.count).toBe(WOUNDS)
    expect([...z.wounds.data.slice(0, stride)]).not.toEqual(old.slice(0, stride))
    expect([...z.wounds.data.slice(stride)]).toEqual(old.slice(stride))
    s.sim.reset()
    s.spawn('w1')
    s.step()
    const fresh = s.sim.list[0]
    expect(fresh.wounds.count).toBe(0)
    expect(fresh.wounds.data.every(v => v === 0)).toBe(true)
  })
  it('blood runs while down is where it was, stops when the body lies, and the cloth drinks it slowly', () => {
    const w = new Wounds(),
      wq = new Float32Array(BONES * 4),
      wp = new Float32Array(BONES * 3),
      rest = rig.bodies[0].rest,
      ran = () => w.data[11] % 1,
      soaked = () => Math.floor(w.data[11]) / 255
    for (let i = 0; i < BONES; i++) wq[i * 4 + 3] = 1
    w.add(3, rest, wq, wp, 1, 0, 0, 0.1, 0, 0, -1, 0.02, Kind.In, 0)
    expect([...w.data.slice(8, 11)].map(v => v + 0)).toEqual([0, -1, 0])
    for (let i = 0; i < 60; i++) w.step(wq, 1 / 60)
    const one = ran()
    expect(one).toBeGreaterThan(0.3)
    expect(one).toBeLessThan(0.8)
    expect(soaked()).toBeLessThan(0.3)
    for (let i = 0; i < BONES; i++) {
      wq[i * 4] = Math.SQRT1_2
      wq[i * 4 + 3] = Math.SQRT1_2
    }
    for (let i = 0; i < 60; i++) w.step(wq, 1 / 60)
    expect(ran()).toBeCloseTo(one, 2)
    expect(soaked()).toBeGreaterThan(0.25)
    for (let i = 0; i < 600; i++) w.step(wq, 1 / 60)
    expect(soaked()).toBe(1)
  })
})

describe('the shape of an impact', () => {
  const rest = new Float32Array(BONES * 3),
    q = new Float32Array(BONES * 4)
  for (let i = 0; i < BONES; i++) q[i * 4 + 3] = 1
  function mark(w: Wounds, x = 0, weapon = 'sidearm', dz = -1) {
    w.add(B.spine2, rest, q, rest, 1, x, 1.31, 0.114, 0, 0, dz, WOUND.shot, Kind.In, WOUND.bone.ribs, weapon)
    return w.seen.slice((w.count - 1) * EACH * 4, w.count * EACH * 4)
  }
  it('opens up a patch hit from the same side, leaving distant and opposing hits alone', () => {
    const w = new Wounds(),
      a = mark(w),
      b = mark(w),
      c = mark(w, 0.005)
    expect(a.slice(0, 3)).toEqual(b.slice(0, 3))
    expect(a.slice(12, 14)).not.toEqual(b.slice(12, 14))
    expect(Math.hypot(b[12], b[13])).toBeCloseTo(1, 5)
    expect(b[3]).toBeGreaterThan(a[3])
    expect(c[3]).toBeGreaterThan(b[3])
    expect(c[15]).toBeGreaterThan(b[15])
    expect(mark(w, 0.13)[3]).toBe(a[3])
    expect(mark(w, 0, 'sidearm', 1)[3]).toBe(a[3])
    w.clear()
    expect(mark(w)).toEqual(a)
  })
  it('keeps a light round narrower than a lever shot, and a harpoon slit longer than either', () => {
    const light = mark(new Wounds(), 0, 'smg'),
      heavy = mark(new Wounds(), 0, 'lever'),
      spear = mark(new Wounds(), 0, 'harpoon')
    expect(light[3]).toBeLessThan(heavy[3])
    expect(spear[14]).toBeGreaterThan(heavy[14])
    expect(heavy[14]).toBeGreaterThan(light[14])
  })
  it('distinguishes cuts and falls back to a finite entry profile for unknown weapon names', () => {
    const cut = (weapon: string) => {
      const w = new Wounds()
      w.add(B.spine2, rest, q, rest, 1, 0, 1.3, 0, 0, -1, 0, WOUND.blade, Kind.Cut, WOUND.bone.soft, weapon)
      return w.data
    }
    const knife = cut('knife'),
      saw = cut('saw'),
      machete = cut('machete')
    expect(knife[14]).toBeGreaterThan(3)
    expect(machete[14]).toBeGreaterThan(knife[14])
    expect(saw[3]).toBeGreaterThan(knife[3])
    expect(Math.abs(saw[13])).toBeGreaterThan(0.9)
    expect(mark(new Wounds(), 0, 'constructor')).toEqual(mark(new Wounds()))
  })
  it('keeps the exact marks and their age on a detached part after the original slot is reused', () => {
    const body = new Wounds(),
      arm = new Wounds(),
      expected = new Float32Array((WOUNDS * EACH + GRID) * 4),
      actual = expected.slice()
    mark(body)
    body.step(q, 0.21)
    mark(body, 0.035)
    arm.copyFrom(body)
    expect(arm.fresh).toBe(body.fresh)
    body.step(q, 0.11)
    body.put(expected, 0, 0.45)
    body.clear()
    mark(body, -0.18)
    arm.step(q, 0.11)
    arm.put(actual, 0, 0.45)
    expect(actual).toEqual(expected)
    expect(arm.count).toBe(2)
    expect(body.count).toBe(1)
  })
})

describe('what the view does with them', () => {
  it('it leaves alone what the simulation keeps, and a second picture changes nothing', () => {
    const { s, z } = hunter(),
      v = view()
    shoot(s, z, B.spine2, 0.3)
    shoot(s, z, B.armR, 1)
    const kept = z.wounds.data.slice()
    v.frame(s.sim.list, 1, camera, 4, 0)
    expect(z.wounds.fresh).toBe(0)
    expect(z.wounds.data).toEqual(kept)
    const seen = z.wounds.seen.slice()
    expect(seen).not.toEqual(kept)
    v.frame(s.sim.list, 1, camera, 4, 0)
    expect(z.wounds.seen).toEqual(seen)
  })
  it('keeps the split fixed on the same skin as a walking body moves underneath it', () => {
    const { s, z } = hunter(),
      v = view(),
      d = drawn(v).data
    shoot(s, z, B.spine2, 0.3)
    shoot(s, z, B.armR, 1)
    v.frame(s.sim.list, 1, camera, 4, s.ctx.now)
    expect(z.wounds.fresh).toBe(0)
    const seen = z.wounds.seen.slice(),
      before = posed(z.body, d, 0),
      p = bodies[z.body].attributes.position as THREE.BufferAttribute
    s.run(0.4)
    v.frame(s.sim.list, 1, camera, 4, s.ctx.now)
    expect(z.wounds.seen).toEqual(seen)
    const after = posed(z.body, d, 0)
    for (let k = 0; k < 2; k++) {
      const at = new THREE.Vector3().fromArray(seen, k * EACH * 4)
      let closest = Infinity,
        vertex = -1
      for (let i = 0; i < p.count; i++) {
        const dist = X.fromBufferAttribute(p, i).distanceToSquared(at)
        if (dist < closest) {
          closest = dist
          vertex = i
        }
      }
      expect(Math.sqrt(closest)).toBeLessThan(0.05)
      expect(X.fromArray(before, vertex * 3).distanceTo(Y.fromArray(after, vertex * 3))).toBeGreaterThan(0.02)
    }
  })
  it('one whose line meets nothing is looked for again, a few times and not for ever', () => {
    const w = new Wounds(),
      rest = new Float32Array(BONES * 3),
      wq = new Float32Array(BONES * 4),
      bones = new Float32Array(B_TEXELS * 4)
    for (let i = 0; i < BONES; i++) {
      wq[i * 4 + 3] = bones[i * 8 + 3] = bones[i * 8 + 7] = 1
    }
    let looked = 0,
      from = 99
    const skin = {
      moved() {
        looked++
      },
      meet() {
        if (looked < from) return false
        met.place.fill(0.5)
        return true
      },
      middle: () => [0, 0, 0],
      back(_b: Float32Array, _r: number, x: number, y: number, z: number, to: Float32Array, at: number) {
        to[at] = x
        to[at + 1] = y
        to[at + 2] = z
      },
    } as unknown as Skin
    const one = () => {
      looked = 0
      w.clear()
      w.add(0, rest, wq, new Float32Array(BONES * 3), 1, 0.1, 1, 0.1, 0, 0, -1, WOUND.shot, Kind.In, 0)
      while (w.fresh && looked < 50) w.settle(skin, bones, 0, rest, 1)
    }
    one()
    expect(looked).toBe(6)
    expect(w.seen[0]).toBeCloseTo(0.1, 5)
    from = 3
    one()
    expect(looked).toBe(3)
    expect(w.seen[0]).toBe(0.5)
  })
})

describe('tears in the chest', () => {
  function chest(body: number, outfit = 0) {
    const v = view(),
      eye = camera.clone(),
      rest = rig.bodies[body].rest,
      wq = new Float32Array(BONES * 4)
    for (let i = 0; i < BONES; i++) wq[i * 4 + 3] = 1
    const z: Shown = {
      body,
      outfit,
      size: 1,
      wp: rest.slice(),
      pp: rest.slice(),
      wq,
      pq: wq.slice(),
      swings: new Swings(),
      gone: new Float32Array(BONES),
      wounds: new Wounds(),
      fade: 0,
      seed: 0.5,
      wet: 0,
      moon: 0,
    }
    const centre = new THREE.Vector3().fromArray(rest, B.spine3 * 3)
    centre.y += 0.1
    eye.position.copy(centre)
    eye.position.z += 1.6
    const hit = (dx = 0) =>
      z.wounds.add(
        B.spine3,
        rest,
        z.wq,
        z.wp,
        z.size,
        centre.x + dx,
        centre.y,
        centre.z + 0.1,
        0,
        0,
        -1,
        0.023,
        Kind.In,
        WOUND.bone.ribs,
        'carbine',
      )
    const frame = (alpha = 1, gore = true) => {
      v.frame([z], alpha, eye, 4, 0, gore)
      return v.tears.mesh.geometry.drawRange.count
    }
    return { v, z, eye, hit, frame }
  }
  /** Only the indexed triangles in this frame count. The pool also holds the last body's unused vertices. */
  function bounds(v: View) {
    const g = v.tears.mesh.geometry,
      p = g.getAttribute('position') as THREE.BufferAttribute,
      box = new THREE.Box3()
    const { start, count } = g.drawRange
    expect(count).toBeGreaterThan(0)
    expect(count % 3).toBe(0)
    expect(start + count).toBeLessThanOrEqual(g.index!.count)
    for (let i = start; i < start + count; i++) box.expandByPoint(X.fromBufferAttribute(p, g.index!.getX(i)))
    return box
  }
  it.each([0, 1, 2, 3, 4, 5])('opens at the first visible triangle of body %i, with depth behind it', body => {
    const { v, z, eye, hit, frame } = chest(body)
    expect(frame()).toBe(0)
    hit()
    expect(frame()).toBeGreaterThan(0)
    const point = entry(body, posed(body, drawn(v).data, 0), eye.position, new THREE.Vector3(0, 0, -1))!
    expect(point).not.toBeNull()
    expect(new THREE.Vector3().fromArray(z.wounds.seen).distanceTo(point)).toBeLessThan(0.001)
    expect(z.wounds.surface[3]).toBeGreaterThan(0)
    const box = bounds(v)
    expect(box.distanceToPoint(point)).toBeLessThan(0.005)
    expect(box.min.z).toBeLessThan(point.z - 0.005)
  })
  it('moves with the interpolated body, disappears with gore off and leaves no geometry on reuse', () => {
    const { v, z, hit, frame } = chest(3)
    hit()
    const count = frame(),
      before = bounds(v)
    for (let i = 0; i < BONES; i++) z.wp[i * 3] += 0.2
    for (const alpha of [0.25, 0.5, 1]) {
      expect(frame(alpha)).toBe(count)
      const box = bounds(v)
      expect(box.min.x - before.min.x).toBeCloseTo(alpha * 0.2, 4)
      expect(box.max.x - before.max.x).toBeCloseTo(alpha * 0.2, 4)
    }
    expect(frame(1, false)).toBe(0)
    expect(frame()).toBe(count)
    z.wounds.clear()
    expect(frame()).toBe(0)
  })
  it('reopens the same patch without stacking two holes, and keeps a separate hit alongside it', () => {
    const { v, hit, frame } = chest(3)
    hit(-0.065)
    const first = frame()
    expect(first).toBeGreaterThan(0)
    hit(-0.065)
    expect(frame()).toBe(first)
    hit(0.065)
    expect(frame()).toBeGreaterThan(first)
    const box = bounds(v)
    expect(box.min.x).toBeLessThan(-0.065)
    expect(box.max.x).toBeGreaterThan(0.065)
  })
  it('ignores the breastplate when the diver is wearing only the suit', () => {
    const { z, hit, frame } = chest(4, 1)
    hit()
    expect(frame()).toBeGreaterThan(0)
    expect(z.wounds.surface[3]).toBeGreaterThan(0)
    expect(z.wounds.surface[3]).not.toBe(PIECE.loose + 1)
  })
})

describe('the grid over the body', () => {
  it('each place where a wound can be seen asks for it, and most of the body asks for none', () => {
    let seed = 7
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      way = () => new THREE.Vector3(dice() - 0.5, dice() - 0.5, dice() - 0.5).normalize(),
      rest = new Float32Array(BONES * 3),
      wq = new Float32Array(BONES * 4),
      wp = new Float32Array(BONES * 3)
    for (let i = 0; i < BONES; i++) wq[i * 4 + 3] = 1
    const out = new Float32Array((WOUNDS * EACH + GRID) * 4),
      bits = (x: number, y: number) => {
        const i = Math.max(0, Math.min(15, Math.floor(x / 0.085 + 8))),
          j = Math.max(0, Math.min(15, Math.floor(y / 0.13)))
        return Math.floor(out[(WOUNDS * EACH + j) * 4 + (i >> 2)] / 64 ** (i & 3)) % 64
      }
    let seen = 0,
      none = 0,
      all = 0,
      side = new THREE.Vector3()
    for (let round = 0; round < 40; round++) {
      const w = new Wounds()
      for (let k = 0; k < WOUNDS; k++) {
        const b = way(),
          kind = [Kind.In, Kind.Out, Kind.Cut, Kind.Torn][k % 4]
        w.add(
          0,
          rest,
          wq,
          wp,
          1,
          (dice() - 0.5) * 1.1,
          dice() * 1.9,
          (dice() - 0.5) * 0.3,
          b.x,
          b.y,
          b.z,
          [WOUND.shot, 0.02, WOUND.blade, WOUND.torn][k % 4],
          kind,
          0.5,
        )
      }
      for (let i = 0; i < 30 * round; i++) w.step(wq, 1 / 60)
      w.put(out, 0, 1)
      for (let i = 0; i < 4000; i++) {
        const x = (dice() - 0.5) * 1.3,
          y = dice() * 2,
          z = (dice() - 0.5) * 0.4,
          mask = bits(x, y)
        all++
        if (!mask) none++
        for (let k = 0; k < WOUNDS; k++) {
          // As the shader asks, see hurt().
          const o = k * EACH * 4,
            d = X.set(x - out[o], y - out[o + 1], z - out[o + 2]),
            b = Y.set(out[o + 4], out[o + 5], out[o + 6]),
            r = out[o + 3],
            t = d.dot(b),
            under = -d.y,
            dd = d.lengthSq(),
            soaked = Math.floor(out[o + 11]) / 255,
            ran = out[o + 11] % 1,
            more = k % 4 === 1 || k % 4 === 3 ? 1.35 : 1
          if (t < -0.2 || t > 0.14 || (dd > 0.05 && (under < 0 || dd - under * under > 0.05))) continue
          const near = Math.sqrt(Math.max(0, dd - t * t)) < r * 5 + 0.03 + 0.07 * soaked
          side.set(0, -1, 0).cross(b)
          if (side.length() > 0.15) side.normalize()
          else side = new THREE.Vector3(0, -1, 0).cross(new THREE.Vector3(0.3, 0.1, 1)).normalize()
          const v = under - r * 0.3,
            runs = v > -0.01 && v < 0.47 * more * ran && Math.abs(d.dot(side)) < 0.05 + r
          if (near || runs) {
            seen++
            expect((mask >> k) & 1, `${round} ${k} ${near} ${runs}`).toBe(1)
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(5000)
    expect(none / all).toBeGreaterThan(0.1)
  })
})

describe('only for the eye', () => {
  it('in slow motion the blood runs on between two steps', () => {
    const { s, z } = hunter(),
      v = view(),
      d = drawn(v).data,
      at = B_TEXELS * 4 + 11,
      at_ = (alpha: number) => {
        v.frame(s.sim.list, alpha, camera, 4, 0)
        return d[at] % 1
      }
    shoot(s, z, B.spine2, 0)
    s.run(0.2)
    const five = [0, 0.25, 0.5, 0.75, 1].map(at_),
      steps = five.slice(1).map((n, i) => n - five[i])
    for (const n of steps) {
      expect(n).toBeGreaterThan(0)
      expect(n).toBeCloseTo(steps[0], 4)
    }
    s.step()
    expect(at_(0)).toBeCloseTo(five[4], 4)
  })
  it('with and without wounds a run is the same, dice and all', () => {
    const run = (none: boolean) => {
      const { s, z } = hunter({ seed: 9 })
      if (none) {
        z.wounds.add = () => {}
        z.wounds.step = () => {}
      }
      let dice = 0
      const was = s.ctx.random
      s.ctx.random = () => {
        dice++
        return was()
      }
      for (let i = 0; i < 12; i++) {
        shoot(s, z, [B.spine2, B.head, B.armL][i % 3], i, 40, (['gun', 'melee', 'blast'] as const)[i % 3])
        s.run(0.3)
      }
      return [dice, z.wounds.count > 0, ...z.wp, ...z.position.toArray()]
    }
    const a = run(false),
      b = run(true)
    expect(a[1]).toBe(true)
    expect(b[1]).toBe(false)
    a[1] = b[1] = 0
    expect(a).toEqual(b)
  })
  it('with gore off nothing of them is drawn, and turned on again they are there', () => {
    const { s, z } = hunter(),
      v = view(),
      d = drawn(v),
      at = B_TEXELS * 4,
      all = () => d.data.slice(at, at + WOUNDS * EACH * 4)
    shoot(s, z, B.spine2, 0)
    v.frame(s.sim.list, 1, camera, 4, 0, false)
    expect(all().every(n => n === 0)).toBe(true)
    v.frame(s.sim.list, 1, camera, 4, 0, true)
    expect(all()[3]).toBeGreaterThan(0.01)
  })
  it('a picture looks for the skin on two of them at most, so that a blast makes no picture late', () => {
    const s = stage({ boards: 0 }),
      v = view()
    for (let i = 0; i < 5; i++) {
      s.spawn('w1', 'walk', 1e6)
      s.run(2)
    }
    const list = s.sim.list
    for (const z of list) {
      const b = B.spine2 * 3
      z.wounds.add(
        B.spine2,
        rig.bodies[z.body].rest,
        z.wq,
        z.wp,
        z.size,
        z.wp[b],
        z.wp[b + 1],
        z.wp[b + 2],
        0,
        0,
        1,
        0.02,
        Kind.In,
        0,
      )
    }
    const left = () => list.filter(z => z.wounds.fresh).length
    expect(left()).toBe(5)
    v.frame(list, 1, camera, 4, 0)
    expect(left()).toBe(3)
    v.frame(list, 1, camera, 4, 0)
    expect(left()).toBe(1)
    v.frame(list, 1, camera, 4, 0)
    expect(left()).toBe(0)
  })
})
