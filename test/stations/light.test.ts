// How much the stations draw in the real map: from one place, and all of it. An 8 GB laptop shares its memory with the picture, so this has a limit.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { MAX_BOARDS, type Ctx, type Spot } from '../../src/contract.ts'
import { drawn } from '../../src/stations/batch.ts'
import { Kit } from '../../src/stations/build.ts'
import { FAR, farther } from '../../src/stations/far.ts'
import { createStations } from '../../src/stations/index.ts'
import { Sheet } from '../../src/stations/materials.ts'
import * as map from '../../src/world/layout.ts'
import { createFake, toSurface } from './fake.ts'

/** Keep the same budget in view. Each tool rack beyond the first seven adds at most 2,500 triangles to the whole map. */
const LIMIT = { view: 60_000, all: 155_000 + (map.WALL_WEAPONS.length - 7) * 2_500 },
  EYE = 1.65,
  V = (p: readonly number[]) => new THREE.Vector3(...(p as [number, number, number]))
/** The stations in the real map, with every file they load. */
async function start(quality: 'low' | 'high' = 'high') {
  const file = (p: string) => {
    const b = readFileSync(`public/${p}`)
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
  }
  const fake = createFake({ guns: false, binary: async p => file(p) }),
    { ctx, rules } = fake,
    spot = <T extends map.Place>(p: T) => ({ ...p, position: V(p.at) })
  Object.assign(ctx, { quality })
  Object.assign(ctx.world, {
    start: spot(map.START),
    zones: map.ZONES,
    windows: map.WINDOWS.map(w => ({ ...spot(w), inside: V(w.inside), outside: V(w.outside) })),
    doors: map.DOORS.map(d => ({ ...spot(d), size: { w: d.w, h: d.h } })),
    wallWeapons: map.WALL_WEAPONS.map(spot),
    perks: map.PERKS.map(spot),
    crates: map.CRATES.map(spot),
    zoneAt: (p: THREE.Vector3) =>
      map.ZONES.find(z => z.rects.some(([x0, x1, z0, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1))?.id ?? null,
  })
  rules.boards.clear()
  for (const w of map.WINDOWS) rules.boards.set(w.id, MAX_BOARDS)
  const stations = createStations(ctx)
  ctx.stations = stations
  await stations.init!()
  stations.reset()
  return { fake, ctx, stations }
}
/** Triangles by place of what a camera sees, or of all there is. Guns belong to the weapons. */
function count(ctx: Ctx, stations: Awaited<ReturnType<typeof start>>['stations'], view: THREE.Frustum | null) {
  const out = new Map<string, number>(),
    ball = new THREE.Sphere(),
    at = new THREE.Matrix4(),
    { root } = stations.look
  const add = (name: string, n: number) => out.set(name, (out.get(name) ?? 0) + n)
  root.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.layers.test(ctx.camera.layers)) return
    for (let q: THREE.Object3D | null = o; q; q = q.parent)
      if ((view && !q.visible) || q.name === 'hung' || q.name === 'offer' || /^(can|stations:eat)/.test(q.name)) return
    if ((m as THREE.BatchedMesh).isBatchedMesh) return
    if (view && m.frustumCulled && !view.intersectsObject(m)) return
    const g = (view ? null : stations.look.solid.loose.find(l => l.mesh === m)?.full) ?? m.geometry,
      n = (g.index ?? g.attributes.position).count / 3
    let top: THREE.Object3D = m
    while (top.parent !== root) top = top.parent!
    add(
      `${top.name} ${m.name || '?'}`,
      n * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1),
    )
  })
  for (const b of [stations.look.solid, stations.look.decal])
    for (const p of b.placed) {
      let top: THREE.Object3D = p.o
      while (top.parent !== root) top = top.parent!
      if (/^(can|stations:eat)/.test(top.name)) continue
      const f = view ? drawn(p) : p.forms[p.form]
      if (view) {
        if (!p.mesh!.layers.test(ctx.camera.layers) || !p.mesh!.getVisibleAt(p.id)) continue
        p.mesh!.getMatrixAt(p.id, at)
        if (!view.intersectsSphere(ball.copy(f.boundingSphere!).applyMatrix4(at))) continue
      }
      add(`${top.name} ${p.o.name}`, f.index!.count / 3)
    }
  return out
}
const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0)

describe('the sheet of signs', () => {
  it('has room for every sign in the real map, each in its own place', async () => {
    // Use the real order and sizes. A weapon's price and its refill tag have different dimensions.
    const spy = vi.spyOn(Sheet.prototype, 'picture')
    try {
      await start()
      const signs = new Map(spy.mock.calls.map(([key], i) => [key, spy.mock.results[i].value]))
      for (const { weapon } of map.WALL_WEAPONS) {
        for (const key of [`chalk:${weapon}`, `tag:${weapon}`, `tag:${weapon}:rounds`])
          expect(signs.has(key), key).toBe(true)
      }
      const all = [...signs]
      for (const [i, [key, a]] of all.entries()) {
        expect(a.u1 - a.u0, key).toBeGreaterThan(0.005)
        for (const [other, b] of all.slice(0, i))
          expect(a.u0 < b.u1 && b.u0 < a.u1 && a.v0 < b.v1 && b.v0 < a.v1, `${key} on ${other}`).toBe(false)
      }
    } finally {
      spy.mockRestore()
    }
  })
})

describe('the triangles of the stations', () => {
  it('are few enough from every place of the map', async () => {
    const { fake, ctx, stations } = await start(),
      { camera, scene } = ctx,
      view = new THREE.Frustum(),
      m = new THREE.Matrix4()
    for (const d of map.DOORS) {
      fake.rules.openDoors.add(d.id)
      ctx.bus.emit('door:open', { door: d.id, at: V(d.at) })
    }
    fake.run(stations, 6, 30)
    const spots: [string, THREE.Vector3][] = [],
      w = ctx.world
    for (const s of [...w.windows, ...w.doors, ...w.wallWeapons, ...w.perks, ...w.crates] as Spot[])
      if (s.id !== 'slip')
        spots.push([
          s.id,
          V([s.position.x - Math.sin(s.yaw) * 1.5, s.position.y + EYE, s.position.z - Math.cos(s.yaw) * 1.5]),
        ])
    for (const z of map.ZONES)
      for (const [i, [x0, x1, z0, z1]] of z.rects.entries())
        spots.push([`${z.id} ${i}`, V([(x0 + x1) / 2, EYE, (z0 + z1) / 2])])
    camera.fov = 78
    camera.aspect = 1.6
    camera.updateProjectionMatrix()
    let most = 0,
      where = ''
    for (const [id, p] of spots)
      for (let i = 0; i < 16; i++) {
        camera.position.copy(p)
        camera.rotation.set(0, (i / 8) * Math.PI, 0)
        camera.updateMatrixWorld()
        scene.updateMatrixWorld()
        stations.sight.look(camera)
        const n = sum(
          count(
            ctx,
            stations,
            view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)),
          ),
        )
        if (n > most) {
          most = n
          where = `${id}, turned by ${i * 22.5} degrees`
        }
      }
    expect(most, `at ${where}`).toBeLessThanOrEqual(LIMIT.view)
    expect(most, 'something is counted').toBeGreaterThan(20_000)
    // Everything as it is from near, whether it can be seen or not.
    const all = count(ctx, stations, null),
      top = [...all]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(x => x.join(' '))
        .join(', ')
    expect(sum(all), `most of it: ${top}`).toBeLessThanOrEqual(LIMIT.all)
  }, 60_000)
  it('are fewer from afar, and the switch does not flicker', async () => {
    const { ctx, stations } = await start(),
      { camera, scene } = ctx,
      { solid, decal } = stations.look,
      gate = ctx.world.doors.find(d => d.id === 'dock-shutter')!,
      out = V([-Math.sin(gate.yaw), 0, -Math.cos(gate.yaw)])
    const stand = (far: number) => {
      camera.position.copy(gate.position).addScaledVector(out, far).setY(EYE)
      camera.lookAt(gate.position.x, EYE, gate.position.z)
      camera.updateMatrixWorld()
      scene.updateMatrixWorld()
      stations.sight.look(camera)
    }
    const parts = solid.placed.filter(p => {
        let o: THREE.Object3D | null = p.o
        while (o && o.name !== 'door:dock-shutter') o = o.parent
        return o && p.lean[p.form] && !p.covered
      }),
      ball = new THREE.Sphere()
    const off = (p: (typeof parts)[number]) =>
        ball.copy(p.forms[p.form].boundingSphere!).applyMatrix4(p.at).distanceToPoint(camera.position),
      n = () => parts.reduce((a, p) => a + drawn(p).index!.count / 3, 0)
    expect(parts.length).toBeGreaterThan(20)
    stand(3)
    const near = n()
    for (const p of parts) expect(drawn(p), p.o.name).toBe(p.forms[p.form])
    stand(12)
    const far = n()
    for (const p of parts) expect(drawn(p), p.o.name).toBe(p.lean[p.form])
    expect(far).toBeLessThan(near * 0.6)
    // Who sways at the border sees no change after the first time.
    for (const from of [3, 12]) {
      stand(from)
      let turns = 0,
        was = parts.map(drawn)
      for (let i = 0; i < 40; i++) {
        stand(8 + (i % 2 ? 0.2 : -0.2))
        const now = parts.map(drawn)
        if (i > 1) turns += now.filter((g, j) => g !== was[j]).length
        was = now
      }
      expect(turns).toBe(0)
    }
    stand(7.75)
    for (const p of parts) if (off(p) < FAR.until) expect(drawn(p)).toBe(p.forms[p.form])
    // What is painted on is never simpler, or it would sink into what it is painted on.
    expect(decal.placed.every(p => p.lean.every(g => !g))).toBe(true)
  }, 60_000)
  it('leave out planks and chain links the same way, and slats that lie under others in the roll', async () => {
    const { fake, ctx, stations } = await start(),
      { camera, scene } = ctx,
      { solid } = stations.look,
      at = new THREE.Vector3()
    expect(solid.loose.length).toBeGreaterThanOrEqual(map.WINDOWS.filter(w => w.sill).length)
    for (const l of solid.loose)
      for (const [far, g] of [
        [3, l.full],
        [14, l.lean],
        [3, l.full],
      ] as const) {
        scene.updateMatrixWorld()
        at.copy(l.ball.center).applyMatrix4(l.mesh.matrixWorld)
        camera.position.copy(at).x += far
        camera.updateMatrixWorld()
        stations.sight.look(camera)
        expect(l.mesh.geometry, `${l.mesh.name} from ${far} m`).toBe(g)
        expect(l.lean.index!.count).toBeLessThan(l.full.index!.count * 0.75)
      }
    const slats = solid.placed.filter(p => p.o.name === 'gate-slat'),
      covered = () => slats.filter(p => p.covered).length,
      gate = ctx.world.doors.find(d => d.id === 'dock-shutter')!
    const shut = covered()
    fake.rules.openDoors.add(gate.id)
    ctx.bus.emit('door:open', { door: gate.id, at: gate.position })
    fake.run(stations, 6, 30)
    expect(covered()).toBeGreaterThan(shut)
    camera.position.copy(gate.position).setY(EYE)
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    stations.sight.look(camera)
    for (const p of slats) if (p.covered) expect(drawn(p)).toBe(p.lean[p.form] ?? p.forms[p.form])
    stations.reset()
    fake.rules.openDoors.clear()
    fake.run(stations, 0.1)
    expect(covered()).toBe(shut)
  }, 60_000)
})

describe('a shape for afar', () => {
  /** How far each corner and each middle of a is from b, at most. */
  const apart = (a: THREE.BufferGeometry, b: THREE.BufferGeometry, every = 1) => {
    const p = a.getAttribute('position'),
      i = a.index!.array,
      q = b.getAttribute('position'),
      to = (v: THREE.Vector3) => toSurface(v, b.index!.array, (n, o) => o.fromBufferAttribute(q, n)).near,
      x = new THREE.Vector3(),
      y = new THREE.Vector3()
    let most = 0
    for (let t = 0; t < i.length; t += 3 * every) {
      x.set(0, 0, 0)
      for (let j = 0; j < 3; j++) {
        y.fromBufferAttribute(p, i[t + j])
        x.addScaledVector(y, 1 / 3)
        if (!j) most = Math.max(most, to(y))
      }
      most = Math.max(most, to(x))
    }
    return most
  }
  it('stays within a dot of the picture of what it stands for, both ways, so that nothing is lost and nothing gapes', async () => {
    const { stations } = await start(),
      seen = new Set<THREE.BufferGeometry>()
    let some = 0
    for (const p of stations.look.solid.placed)
      p.forms.forEach((g, i) => {
        const far = p.lean[i]
        if (!far || seen.has(g)) return
        seen.add(g)
        some++
        expect(far.index!.count).toBeLessThanOrEqual(g.index!.count * 0.75)
        const every = Math.ceil(g.index!.count / 900)
        expect(apart(g, far, every), `${p.o.name}: something is gone`).toBeLessThan(0.02)
        expect(apart(far, g, Math.ceil(far.index!.count / 900)), `${p.o.name}: something is new`).toBeLessThan(0.02)
      })
    expect(some).toBeGreaterThan(30)
  }, 60_000)
  it('keeps a thin rod and what is written, and is none where there is nothing to leave out', () => {
    const rod = new Kit().rod('steel', 0.004, 1, { seg: 12 }).geometry(),
      far = farther(rod)!,
      box = new THREE.Box3().setFromBufferAttribute(far.getAttribute('position') as THREE.BufferAttribute)
    expect(far.index!.count).toBeGreaterThanOrEqual(8 * 3)
    expect(box.max.y - box.min.y).toBeCloseTo(1, 3)
    expect(farther(new Kit().box('steel', 1, 1, 1, { bevel: 0 }).geometry())).toBeNull()
  })
})
