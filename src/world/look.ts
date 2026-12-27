// The drawn cannery: loads what tools/world/ made, and puts it in the scene. Nothing here decides where anything is; layout.ts does.
import * as THREE from 'three'
import type { Assets, Ctx, DoorId, Glow, Glows, ZoneId } from '../contract.ts'
import { DOORS, MOON, MOON_COLOR, MOON_LIGHT, SIGNS, SKY_LIGHT, WATER, ZONES, zoneOf } from './layout.ts'
import { createAge } from './age.ts'
import { createAir } from './air.ts'
import { createFeet } from './feet.ts'
import { createGlows, GLOW, GLOWS } from './glow.ts'
import { createGlowList } from './glows.ts'
import { createEye } from './eye.ts'
import { createLamps, type Lamps } from './lamps.ts'
import { createLeaks } from './leaks.ts'
import { createLife } from './life.ts'
import { createMirror, type Mirror } from './mirror.ts'
import { createNight } from './night.ts'
import { createRooms } from './rooms.ts'
import { createSignals, signalUniforms } from './signals.ts'
import { createSight, slice, type Slice } from './sight.ts'
import { createSea } from './sea.ts'
import { drawn, type Surge } from './surge.ts'
import { createWave } from './wave.ts'
import { buildingMaterial, glassMaterial, grain, lightMaterial, type Shared } from './shade.ts'
import { createTraces } from './traces.ts'
import { createWet } from './wet.ts'

/** short: two bytes for each index and not four. low, wide: where the texture coordinates begin, and how far they go in the 65,535 steps of the file. */
interface MeshInfo { name: string; props: boolean; vertices: number; triangles: number; short: boolean; low: [number, number]; wide: [number, number]; index: number; p: number; n: number; uv: number; lm: number; a: number; b: number; c: number; d: number; t: number }
interface Box { zone: ZoneId; low: number[]; step: number[]; count: number[]; first: number }
interface Info { size: number; reach: { moon: number; lamps: number; live: number }; meshes: MeshInfo[]; probes: { width: number; height: number; depth: number; boxes: Box[]; moon: number; lamps: number } }

export interface Look {
  step(dt: number, tide: number): void
  frame(dt: number, alpha: number): void
  reset(): void
  setDoor(id: DoorId, open: boolean, at_once?: boolean): void
  /** For the tests and the page of this part. */
  building: THREE.Group; lamps: Lamps; mirror: Mirror; glows: Glows
  /** Opens the sea and every room all round, for pictures that no eye of the game takes. tools/world/rooms.mjs needs that. */
  open(): THREE.Object3D[]
}

const SURFACES = 19, PROP_LAYERS = 20

/** Cuts the three atlases of a set into two array textures: colour with occlusion, and slope with roughness and metal. */
async function layers(assets: Assets, name: string, count: number, size: number): Promise<{ color: THREE.DataArrayTexture; shape: THREE.DataArrayTexture; fill(): Promise<void> }> {
  const make = (srgb: boolean) => {
    const t = new THREE.DataArrayTexture(null, size, size, count)
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8
    return t
  }
  const color = make(true), shape = make(false)
  let turn = 0
  async function fill() {
    const mine = ++turn
    const got = await Promise.allSettled(['color', 'slope', 'arm'].map(k => assets.pixels(`world/${name}-${k}.webp`))), ready = got.flatMap(g => g.status === 'fulfilled' ? [g.value] : [])
    try {
      const bad = got.find(g => g.status === 'rejected')
      if (bad) throw bad.reason
      if (mine !== turn) return // the graphics card went a second time, and a newer one is at it
      const [c, n, r] = ready as [ImageBitmap, ImageBitmap, ImageBitmap]
      const a = new Uint8Array(size * size * 4 * count), b = new Uint8Array(size * size * 4 * count)
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size
      const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!
      const read = (im: ImageBitmap, i: number) => { const w = im.width / 4; g.drawImage(im, (i % 4) * w, Math.floor(i / 4) * w, w, w, 0, 0, size, size); return g.getImageData(0, 0, size, size).data }
      const row = size * 4
      for (let i = 0; i < count; i++) {
        if (Math.floor(i / 4) * c.width / 4 >= c.height) break
        const tint = read(c, i), slope = read(n, i), side = read(n, i + 4 * Math.round(n.height / 2 / (n.width / 4))), arm = read(r, i) // the slopes across lie under those along
        for (let y = 0; y < size; y++) { // the first row of a texture is the bottom one
          const from = y * row, to = ((i + 1) * size - 1 - y) * row
          a.set(tint.subarray(from, from + row), to); b.set(slope.subarray(from, from + row), to)
          for (let k = 0; k < row; k += 4) { a[to + k + 3] = arm[from + k]!; b[to + k + 1] = side[from + k]!; b[to + k + 2] = arm[from + k + 1]!; b[to + k + 3] = arm[from + k + 2]! }
        }
      }
      color.image.data = a; shape.image.data = b; color.needsUpdate = shape.needsUpdate = true
    } finally { for (const im of ready) im.close() }
  }
  await fill()
  return { color, shape, fill }
}

/** Enamel plates and paint, all in one mesh. */
function signs(paint: THREE.Texture, shared: Shared): THREE.Mesh {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], tri: number[] = []
  for (const { cell, at: [x, y, z], yaw, w, tall = 1, left = [1, 1] } of SIGNS) {
    const c = Math.cos(yaw), s = Math.sin(yaw), u = (cell % 4) / 4, v = 1 - (Math.floor(cell / 4) + 1) / 4, first = at.length / 3
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { const k = (0.5 - i) * w; at.push(x + k * c, y + (j - 0.5) * w * 0.5 * tall, z - k * s); normal.push(-s, 0, -c); uv.push(u + i / 4, v + (0.5 + (j - 0.5) * tall) / 4); color.push(1, 1, 1, left[i]) }
    tri.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); g.setIndex(tri)
  paint.anisotropy = 8
  const m = new THREE.MeshStandardMaterial({ map: paint, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  lightMaterial(m, shared)
  const mesh = new THREE.Mesh(g, m); mesh.name = 'signs'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false
  return mesh
}

/** shared: what our shaders have in common. It comes in empty, and whoever has it already finds it full when this is done. */
export async function createLook(ctx: Ctx, shared: Shared, surge: Surge): Promise<Look> {
  const { assets, renderer, scene } = ctx, high = ctx.quality === 'high'
  const [file, lightA, lightB, lightC, surfaces, props, sky, paint, shines] = await Promise.all([
    assets.binary('world/cannery.bin'), assets.texture('world/light-moon.webp'), assets.texture('world/light-lamps.webp'), assets.texture('world/light-live.webp'),
    layers(assets, 'surfaces', SURFACES, high ? 1024 : 512), layers(assets, 'props', PROP_LAYERS, high ? 512 : 256), assets.texture('world/sky.jpg', { srgb: true }), assets.texture('world/signs.webp', { srgb: true }), createRooms(assets, shared, high),
  ])
  for (const t of [lightA, lightB, lightC]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; t.needsUpdate = true }
  const head = new DataView(file).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as Info, base = 4 + head

  // ---- light for whatever moves
  const P = info.probes
  const volume = (at: number) => {
    const t = new THREE.Data3DTexture(new Uint16Array(file, base + at, P.width * P.height * P.depth * 4), P.width, P.height, P.depth)
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 2; t.needsUpdate = true
    return t
  }
  const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])
  const power = ZONES.map(() => new THREE.Vector3(1, 1, 1)), age = createAge(ctx), wAge = { value: 0 }, wSwept = { value: 0 }, time = { value: 0 }, flash = { value: 0 }, toMoon = v3(MOON).negate().normalize(), moonColor = v3(MOON_COLOR).multiplyScalar(MOON_LIGHT / Math.PI)
  Object.assign(shared, {
    wProbeA: { value: volume(P.moon) }, wProbeB: { value: volume(P.lamps) }, wProbeSize: { value: new THREE.Vector3(P.width, P.height, P.depth) },
    wLow: { value: P.boxes.map(b => v3(b.low)) }, wStep: { value: P.boxes.map(b => v3(b.step)) }, wCount: { value: P.boxes.map(b => v3(b.count)) }, wFirst: { value: P.boxes.map(b => b.first) },
    wPower: { value: power }, wMoonDir: { value: toMoon }, wMoonColor: { value: moonColor }, wSkyColor: { value: new THREE.Vector3(0.09, 0.13, 0.17).multiplyScalar(SKY_LIGHT) }, wTime: time, wFlash: flash, wAge, wSwept, wGrain: { value: grain() },
    ...signalUniforms(),
  } satisfies Shared)

  // ---- the building
  const building = new THREE.Group(); building.name = 'cannery'
  const mirror = createMirror(scene, ctx.camera, shared, () => ctx.quality === 'high' && !!zoneOf(ctx.camera.matrixWorld.elements[12]!, ctx.camera.matrixWorld.elements[14]!), // from outside one sees no floor
     building, new Set(['outside', 'stations', 'drowned']), camera => show(camera))
  const zones = new Map<string, THREE.Group>(), materials = new Map<string, THREE.MeshStandardMaterial[]>(), doors = new Map<string, { mesh: THREE.Group; zone: string; open: boolean; now: number; way: THREE.Vector3 }>()
  const index = (z: string) => Math.max(0, P.boxes.findIndex(b => b.zone === z))
  const wGlow = { value: 26 }, wTide = { value: 0 }, lit: [THREE.IUniform<THREE.Vector3>, number][] = [] // whose light follows the power of which zone
  /** Every room twice, with the same corners, its triangles once in order along x and once along z. Each picture takes what is shorter. */
  const pieces: { room: string; mesh: THREE.Mesh; ways: { g: THREE.BufferGeometry; slices: Slice[] }[] }[] = []
  for (const m of info.meshes) {
    const at = <T>(Kind: { new (b: ArrayBuffer, o: number, n: number): T }, o: number, n: number) => new Kind(file, base + o, n)
    const g = new THREE.BufferGeometry(), n = m.vertices, normal = at(Int8Array, m.n, n * 4), sway = new Int8Array(n)
    for (let i = 0; i < n; i++) sway[i] = normal[i * 4 + 3]!
    g.setAttribute('position', new THREE.BufferAttribute(at(Float32Array, m.p, n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
    const steps = at(Uint16Array, m.uv, n * 2), uv = new Float32Array(n * 2)
    for (let i = 0; i < uv.length; i++) uv[i] = m.low[i & 1]! + (steps[i]! / 65535) * m.wide[i & 1]!
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aLm', new THREE.BufferAttribute(at(Uint16Array, m.lm, n * 2), 2, true))
    for (const [k, o] of [['aLa', m.a], ['aLb', m.b], ['aLc', m.c], ['aData', m.d], ['aTint', m.t]] as const) g.setAttribute(k, new THREE.BufferAttribute(at(Uint8Array, o, n * 4), 4, true))
    g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1, true))
    const list = m.short ? at(Uint16Array, m.index, m.triangles * 3) : at(Uint32Array, m.index, m.triangles * 3); g.setIndex(new THREE.BufferAttribute(list, 1))
    g.computeBoundingBox(); g.computeBoundingSphere()
    const [kind, door] = m.name.split(':') as [string, string?]
    const home = door ? DOORS.find(d => d.id === door)!.zone : kind
    const zone = ZONES.find(z => z.id === home)
    let mat: THREE.Material
    if (kind === 'glass') mat = glassMaterial(shared)
    else {
      const set = m.props ? props : surfaces, wLamp = { value: new THREE.Vector3(1, 1, 1) }
      lit.push([wLamp, index(zone ? home : 'slipway')]) // what falls on the walls outside comes for the most part from there
      const b = buildingMaterial({
        wColor: { value: set.color }, wShape: { value: set.shape }, wMapA: { value: lightA }, wMapB: { value: lightB }, wMapC: { value: lightC }, wReachA: { value: info.reach.moon }, wReachB: { value: info.reach.lamps }, wReachC: { value: info.reach.live },
        wLamp, wGlow, wScans: { value: m.props ? 1 : 0 },
      }, shared, () => ctx.quality === 'high')
      if (kind === 'outside' || kind === 'above') b.side = THREE.DoubleSide // the walls are hollow: through a hairline between two pieces one sees the back of the outer one, not the sky
      const list = materials.get(home); if (list) list.push(b); else materials.set(home, [b])
      mat = b
    }
    const mesh = new THREE.Mesh(g, mat); mesh.name = m.name + (m.props ? ' scans' : '')
    mesh.receiveShadow = true; mesh.matrixAutoUpdate = !!door
    if (kind === 'glass') mesh.renderOrder = 2.55 // after the mist, which hangs outside
    if (kind === 'outside' || kind === 'above' || zone && !door) {
      const other = new THREE.BufferGeometry(), turned = list.slice(), p = g.getAttribute('position').array
      for (const k in g.attributes) other.setAttribute(k, g.attributes[k]!)
      other.setIndex(new THREE.BufferAttribute(turned, 1)); other.boundingBox = g.boundingBox; other.boundingSphere = g.boundingSphere
      pieces.push({ room: m.name, mesh, ways: [{ g, slices: slice(p, list, 0) }, { g: other, slices: slice(p, turned, 2) }] })
    }
    let into = zones.get(m.name); if (!into) { into = new THREE.Group(); into.name = m.name; zones.set(m.name, into); building.add(into) }
    into.add(mesh)
    if (door) { const d = DOORS.find(q => q.id === door)!; doors.set(door, { mesh: into, zone: d.zone, open: false, now: 0, way: door === 'freezer-door' ? new THREE.Vector3(-d.w * 0.985, 0, 0) : door === 'net-gate' ? new THREE.Vector3(d.w * 0.985, 0, 0) : new THREE.Vector3(0, d.h * 0.985, 0) }) }
  }
  building.add(signs(paint, shared))
  scene.add(building)
  const sea = createSea(ctx, sky, shared, toMoon); scene.add(sea.group)
  const lamps = createLamps(ctx, power, shared, age); scene.add(lamps.group)
  const colours = createGlowList(ctx, power, shared), glowing = createGlows(colours.list, shared)
  const air = createAir(shared, wTide); scene.add(air.group)
  const signals = createSignals(ctx, shared); scene.add(signals.group)
  const feet = createFeet(ctx); const left = createTraces(wAge), wFog = { value: 0 }, leaks = createLeaks(shared, wFog), wet = createWet(ctx, left.map, shared); scene.add(feet.mesh, left.mesh, leaks.mesh, wet.mesh)
  const life = createLife(ctx, shared); scene.add(life.group)
  const night = createNight(shared); scene.add(night.group)
  const wave = createWave(ctx.camera, shared, surge); scene.add(wave.group)

  // ---- what shines back
  let seen: THREE.WebGLRenderTarget[] = []
  /** Sends the surfaces and the pictures of the rooms to the graphics card and lets go of our own copies. */
  function settle() {
    for (const t of [surfaces.color, surfaces.shape, props.color, props.shape]) { renderer.initTexture(t); (t.image as { data: unknown }).data = null }
    renderer.initTexture(shines.texture); for (const m of shines.texture.mipmaps) (m as { data: unknown }).data = null
    for (const t of seen) t.dispose()
    seen = shines.plain(renderer)
    scene.environment = seen[3]!.texture // here and not at the first picture, or every plain material gets its shader built twice
  }
  settle()
  /** What stands around a coloured lamp, whole and with the doors as they are now. */
  const around = (g: Glow) => {
    const was = building.children.map(o => [o, o.visible] as const), cut = pieces.map(p => [p.mesh.geometry, { ...p.mesh.geometry.drawRange }] as const), panes: THREE.Object3D[] = []
    building.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m?.transparent && o.visible) { o.visible = false; panes.push(o) } })
    for (const [k, z] of zones) { const d = k.startsWith('door:') ? doors.get(k.slice(5)) : null; z.visible = d ? d.now < 1 : k !== 'above' && (k === g.zone || k === 'outside' || ZONES.some(q => q.id === k)) }
    for (const p of pieces) p.mesh.geometry.setDrawRange(0, Infinity)
    return { what: building, done() { for (const [o, v] of was) o.visible = v; for (const [geo, r] of cut) geo.setDrawRange(r.start, r.count); for (const o of panes) o.visible = true } }
  }
  glowing.draw(renderer, Infinity, around)
  let returns = 0
  ctx.bus?.on('graphics:restored', ({ wait }) => {
    const mine = ++returns
    wait(Promise.all([surfaces.fill(), props.fill(), shines.fill()]).then(() => { if (mine === returns && !renderer.getContext().isContextLost()) { settle(); glowing.renew() } }))
  })
  ctx.bus?.on('quality', () => { for (const list of materials.values()) for (const m of list) m.needsUpdate = true })

  // ---- fog, and which zones can be seen
  const fog = new THREE.FogExp2(0x070c10, 0.012); scene.fog = fog; scene.background = null
  const eye = createEye(ctx.camera, fog); let tide = 0
  /** Whether one can look through a door: at the net always, and at the others from the moment they are paid for. Stations begins to open
   *  them then, and says so with setDoor only when somebody fits through. From behind, a shut door stands at the far end of its opening,
   *  and the threshold before it belongs to the other room. */
  const through = (id: string, from: string) => { const d = doors.get(id)!; return id === 'net-gate' || d.now > 0.001 || from !== d.zone || !!ctx.rules?.openDoors.has(id) }
  /** All that goes by where the eye is, and not by the time: the air, the lamps that are live, the sky, what shines back. */
  let cutTo = false // the shadow maps are of the place before the cut, until the eye has had its picture
  function place(dt: number, cut: boolean, drawing: boolean) {
    cutTo ||= cut
    eye.place(dt, tide, cut, drawing); lamps.frame(dt, eye.zone, cut); sea.follow(eye.at, eye.density)
    const env = seen[ZONES.findIndex(z => z.id === eye.zone)] ?? seen[3]; if (env) scene.environment = env.texture
  }
  const range: [number, number] = [0, 0], sight = createSight(), rooms = [...zones].filter(([k]) => k === 'outside' || k === 'above' || ZONES.some(z => z.id === k)), leaves = [...zones].filter(([k]) => k.startsWith('door:'))
  /** Just before a picture, or the picture in the puddles, is drawn: takes away what cannot be in it. Says whether the shadows have to be drawn for it. */
  const inPicture = (zone: string) => zones.get(zone)!.visible
  function show(camera: THREE.Camera): boolean {
    if (eye.jumped()) place(0, true, true)
    sight.look(camera, through, camera !== ctx.camera)
    for (const [k, g] of rooms) g.visible = sight.parts.has(k)
    for (const p of pieces) {
      const part = sight.parts.get(p.room); if (!part) continue
      let least = Infinity
      for (const way of p.ways) { sight.range(way.slices, part, range); const n = range[1] - range[0]; if (n < least) { least = n; p.mesh.geometry = way.g; way.g.setDrawRange(range[0], n) } }
    }
    const open = sight.parts.get('outside'); sea.group.visible = !!open; if (open) sea.part.fromArray(open)
    wave.show(camera === ctx.camera && (!!open || sight.parts.has('slipway')))
    if (camera === ctx.camera) { life.show(inPicture, eye.zone); leaks.show(inPicture); wFog.value = fog.density; night.show(sight.parts.has('above'), fog.density) } // the mirror leaves both out
    for (const [, g] of leaves) g.visible = !ctx.stations // it draws the doors that move. These are for our own page and for the pictures of what shines back
    const fresh = cutTo; if (camera === ctx.camera && cutTo) { lamps.renew(); cutTo = false } // the puddles have used them up, and without what they leave out
    return fresh
  }

  return {
    building, lamps, mirror, glows: { list: colours.list, glsl: GLOW, count: GLOWS, uniforms: { gAt: shared.gAt!, gLight: shared.gLight!, gWay: shared.gWay!, gFrom: shared.gFrom!, gFar: shared.gFar! } },
    open() { sea.group.visible = true; sea.part.set(-1, -1, 1, 1); for (const p of pieces) p.mesh.geometry.setDrawRange(0, Infinity); return [building, sea.group] },
    step(dt, level) {
      tide = level; age.step(dt); lamps.step(dt, level)
      life.step(dt, level); wet.step()
      for (const d of doors.values()) if (d.now !== Number(d.open)) { d.now = d.open ? Math.min(1, d.now + dt / 1.5) : 0; if (d.now === 1 || !d.open) glowing.renew() }
    },
    frame(dt, alpha) {
      time.value = ctx.now + alpha / 60; wTide.value = tide; wAge.value = age.now; wSwept.value = surge.wet
      for (const d of doors.values()) { const k = d.now * d.now * (3 - 2 * d.now); d.mesh.position.copy(d.way).multiplyScalar(k) }
      place(dt, eye.jumped(), false); flash.value = lamps.sky
      signals.frame(time.value, tide, life.gust); colours.frame(); glowing.frame(); glowing.draw(renderer, 1, around)
      for (const [u, z] of lit) u.value.copy(power[z]!)
      life.frame(alpha, eye.zone); air.frame(dt, ctx); feet.frame(eye.at, fog.density); left.frame(); wet.frame(time.value, fog.density)
      const level = WATER.calm + (WATER.high - WATER.calm) * tide + life.creep - 1.1 * drawn(surge.at); sea.frame(level, tide); wave.frame(alpha, level)
    },
    reset() { life.reset(); wet.reset(); lamps.reset(); age.reset(); tide = 0; if ([...doors.values()].some(d => d.now > 0)) glowing.renew(); for (const d of doors.values()) d.open = false, d.now = 0 },
    setDoor(id, open, at_once) { const d = doors.get(id); if (d) { d.open = open; if ((at_once || !open) && d.now !== Number(open)) { d.now = Number(open); glowing.renew() } } },
  }
}
