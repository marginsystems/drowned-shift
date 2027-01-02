import * as THREE from 'three'
import type { Ctx, DoorId, Glows, ZoneId } from '../contract.ts'
import { isPhone, releaseBytes } from '../core/phone.ts'
import type { Box as Space, Part } from '../core/covers.ts'
import { DOORS, MOON, MOON_COLOR, MOON_LIGHT, SIGNS, SKY_LIGHT, WATER, ZONES, zoneOf } from './layout.ts'
import { createAge } from './age.ts'
import { createAir } from './air.ts'
import { layers, line, picture } from './card.ts'
import { createFeet } from './feet.ts'
import { createGlows, GLOW, GLOWS } from './glow.ts'
import { createGlowList } from './glows.ts'
import { createEye } from './eye.ts'
import { createLamps } from './lamps.ts'
import { createLeaks } from './leaks.ts'
import { createLife } from './life.ts'
import { createMirror } from './mirror.ts'
import { createNight } from './night.ts'
import { createPlates } from './plates.ts'
import { createRooms } from './rooms.ts'
import { createSignals, signalUniforms } from './signals.ts'
import { unpackRooms } from './packed.ts'
import { OPENINGS, createSight, slice, type Slice } from './sight.ts'
import { createSea } from './sea.ts'
import { buildingMaterial, glassMaterial, grain, lightMaterial, type Shared } from './shade.ts'
import { createTraces } from './traces.ts'
import { createWake } from './wake.ts'
import { createWet } from './wet.ts'

interface MeshInfo {
  name: string
  props: boolean
  vertices: number
  triangles: number
  short: boolean
  low: [number, number]
  wide: [number, number]
  index: number
  p: number
  n: number
  uv: number
  lm: number
  a: number
  b: number
  c: number
  d: number
  t: number
}
interface Box {
  zone: ZoneId
  low: number[]
  step: number[]
  count: number[]
  first: number
}
interface Thin {
  meshes: { name: string; props: boolean; levels: [number, number][] }[]
}
interface Probes {
  width: number
  height: number
  depth: number
  boxes: Box[]
  moon: number
  lamps: number
}
interface Info {
  size: number
  reach: { moon: number; lamps: number; live: number }
  meshes: MeshInfo[]
  probes: Probes
}

export interface Look {
  step(dt: number, tide: number): void
  frame(dt: number, alpha: number): void
  reset(): void
  setDoor(id: DoorId, open: boolean, at_once?: boolean): void
  building: THREE.Group
  glows: Glows
  open(): THREE.Object3D[]
  dispose(): void
}

const SURFACES = 19,
  PROP_LAYERS = 20
const ALL: Part = [-1, -1, 1, 1]
const WHOLE = 0,
  AFAR = 1,
  WET = 2
const FAR = 8

function signs(paint: THREE.Texture, shared: Shared): THREE.Mesh {
  const at: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    tri: number[] = []
  for (const {
    cell,
    at: [x, y, z],
    yaw,
    w,
    tall = 1,
    left = [1, 1],
  } of SIGNS) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      u = (cell % 4) / 4,
      v = 1 - (Math.floor(cell / 4) + 1) / 4,
      first = at.length / 3
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const k = (0.5 - i) * w
      at.push(x + k * c, y + (j - 0.5) * w * 0.5 * tall, z - k * s)
      normal.push(-s, 0, -c)
      uv.push(u + i / 4, v + (0.5 + (j - 0.5) * tall) / 4)
      color.push(1, 1, 1, left[i])
    }
    tri.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  g.setIndex(tri)
  const m = new THREE.MeshStandardMaterial({
    map: paint,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  lightMaterial(m, shared)
  const mesh = new THREE.Mesh(g, m)
  mesh.name = 'signs'
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  return mesh
}

interface SeenDoor {
  mesh: THREE.Group
  zone: string
  open: boolean
  now: number
  way: THREE.Vector3
  opening: Space
}

interface Piece {
  room: string
  mesh: THREE.Mesh
  whole: number
  kinds: Slice[][][]
}

export async function createLook(ctx: Ctx, shared: Shared): Promise<Look> {
  const { assets, renderer, scene } = ctx,
    high = ctx.quality === 'high',
    phone = isPhone()
  const next = line(),
    plain = (t: THREE.Texture) => {
      t.generateMipmaps = false
      t.minFilter = THREE.LinearFilter
    },
    photo = (t: THREE.Texture) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
    }
  const one = (name: string, like: (t: THREE.Texture) => void, width?: () => number) => {
    const path = `world/${name}`
    return assets.binary(path).then(() => next(() => picture(assets, renderer, path, like, width)))
  }
  const ktx = (name: string) =>
    assets.texture(`world/phone/${name}.ktx2`, { srgb: false }).then(texture => {
      texture.generateMipmaps = false
      texture.minFilter = texture.magFilter = THREE.LinearFilter
      texture.anisotropy = 1
      return {
        texture,
        fill: () =>
          new Promise<void>(done => {
            texture.needsUpdate = true
            renderer.initTexture(texture)
            done()
          }),
      }
    })
  const lightMap = (name: string) => (phone ? ktx(name) : one(`${name}.webp`, plain))
  const set = (name: string, count: number, size: number, fine: number) =>
    Promise.all(['color', 'slope', 'arm'].map(k => assets.binary(`world/${name}-${k}.webp`))).then(() =>
      next(() => layers(assets, renderer, name, count, size, fine)),
    )
  const [file, less, lightA, lightB, lightC, surfaces, props, sky, paint, shines] = await Promise.all([
    phone ? assets.binary('world/phone/cannery.bin').then(unpackRooms) : assets.binary('world/cannery.bin'),
    phone ? Promise.resolve(null) : assets.binary('world/rooms-thin.bin'),
    lightMap('light-moon'),
    lightMap('light-lamps'),
    lightMap('light-live'),
    set(phone ? 'phone/surfaces' : 'surfaces', SURFACES, phone ? 256 : high ? 1024 : 512, phone ? 256 : 512),
    set(phone ? 'phone/props' : 'props', PROP_LAYERS, phone ? 128 : high ? 512 : 256, phone ? 128 : 256),
    one(
      'sky.jpg',
      t => {
        photo(t)
        t.wrapS = THREE.RepeatWrapping
      },
      phone ? () => 1024 : undefined,
    ),
    one(phone ? 'phone/signs.webp' : 'signs.webp', photo),
    assets.binary('world/rooms-soft.webp').then(() => next(() => createRooms(assets, shared, phone))),
  ])
  const head = new DataView(file).getUint32(0, true),
    info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as Info,
    base = 4 + head
  const brief = less ? new DataView(less).getUint32(0, true) : 0,
    thin = less ? (JSON.parse(new TextDecoder().decode(new Uint8Array(less, 4, brief))) as Thin).meshes : null

  const P = info.probes
  const probeWords = P.width * P.height * P.depth * 4
  if (P.lamps !== P.moon + probeWords * Uint16Array.BYTES_PER_ELEMENT)
    throw new Error('Unexpected probe layout in cannery.bin')
  const probes = new THREE.Data3DTexture(
    new Uint16Array(file, base + P.moon, 2 * probeWords),
    P.width,
    P.height,
    2 * P.depth,
  )
  probes.format = THREE.RGBAFormat
  probes.type = THREE.HalfFloatType
  probes.minFilter = probes.magFilter = THREE.LinearFilter
  probes.unpackAlignment = 2
  probes.needsUpdate = true
  const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])
  const power = ZONES.map(() => new THREE.Vector3(1, 1, 1)),
    age = createAge(ctx),
    wAge = { value: 0 },
    time = { value: 0 },
    flash = { value: 0 },
    toMoon = v3(MOON).negate().normalize(),
    moonColor = v3(MOON_COLOR).multiplyScalar(MOON_LIGHT / Math.PI)
  Object.assign(shared, {
    wProbes: { value: probes },
    wProbeSize: { value: new THREE.Vector3(P.width, P.height, 2 * P.depth) },
    wLow: { value: P.boxes.map(b => v3(b.low)) },
    wStep: { value: P.boxes.map(b => v3(b.step)) },
    wCount: { value: P.boxes.map(b => v3(b.count)) },
    wFirst: { value: P.boxes.map(b => b.first) },
    wPower: { value: power },
    wMoonDir: { value: toMoon },
    wMoonColor: { value: moonColor },
    wSkyColor: { value: new THREE.Vector3(0.09, 0.13, 0.17).multiplyScalar(SKY_LIGHT) },
    wTime: time,
    wFlash: flash,
    wAge,
    wGrain: { value: grain() },
    ...signalUniforms(),
  } satisfies Shared)

  const painted = createPlates(ctx, shared)
  painted.catch(() => {})

  const building = new THREE.Group()
  building.name = 'cannery'
  const all = () => !building.frustumCulled
  const mirror = createMirror(
    scene,
    ctx.camera,
    shared,
    () =>
      ctx.quality === 'high' &&
      (all() || !!zoneOf(ctx.camera.matrixWorld.elements[12], ctx.camera.matrixWorld.elements[14])),
    building,
    new Set(['outside', 'stations', 'drowned']),
    camera => show(camera),
    all,
  )
  const zones = new Map<string, THREE.Group>(),
    materials = new Map<string, THREE.MeshStandardMaterial[]>(),
    doors = new Map<string, SeenDoor>()
  const index = (z: string) =>
    Math.max(
      0,
      P.boxes.findIndex(b => b.zone === z),
    )
  const wGlow = { value: 26 },
    wTide = { value: 0 },
    lit: [THREE.IUniform<THREE.Vector3>, number][] = []
  const wake = createWake(ctx)
  const pieces: Piece[] = []
  for (const m of info.meshes) {
    const at = <T>(Kind: { new (b: ArrayBuffer, o: number, n: number): T }, o: number, n: number) =>
      new Kind(file, base + o, n)
    const g = new THREE.BufferGeometry(),
      n = m.vertices,
      normal = at(Int8Array, m.n, n * 4),
      sway = new Int8Array(n)
    for (let i = 0; i < n; i++) sway[i] = normal[i * 4 + 3]!
    g.setAttribute('position', new THREE.BufferAttribute(at(Float32Array, m.p, n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
    const steps = at(Uint16Array, m.uv, n * 2),
      uv = new Float32Array(n * 2)
    for (let i = 0; i < uv.length; i++) uv[i] = m.low[i & 1] + (steps[i] / 65535) * m.wide[i & 1]
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aLm', new THREE.BufferAttribute(at(Uint16Array, m.lm, n * 2), 2, true))
    for (const [k, o] of [
      ['aLa', m.a],
      ['aLb', m.b],
      ['aLc', m.c],
      ['aData', m.d],
      ['aTint', m.t],
    ] as const)
      g.setAttribute(k, new THREE.BufferAttribute(at(Uint8Array, o, n * 4), 4, true))
    g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1, true))
    const list = m.short ? at(Uint16Array, m.index, m.triangles * 3) : at(Uint32Array, m.index, m.triangles * 3)
    g.setIndex(new THREE.BufferAttribute(list, 1))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const [kind, door] = m.name.split(':') as [string, string?]
    const home = door ? DOORS.find(d => d.id === door)!.zone : kind
    const zone = ZONES.find(z => z.id === home)
    let mat: THREE.Material
    if (kind === 'glass') mat = glassMaterial(shared)
    else {
      const set = m.props ? props : surfaces,
        wLamp = { value: new THREE.Vector3(1, 1, 1) }
      lit.push([wLamp, index(zone ? home : 'slipway')])
      const b = buildingMaterial(
        {
          wColor: { value: set.color },
          wShape: { value: set.shape },
          wMapA: { value: lightA.texture },
          wMapB: { value: lightB.texture },
          wMapC: { value: lightC.texture },
          wReachA: { value: info.reach.moon },
          wReachB: { value: info.reach.lamps },
          wReachC: { value: info.reach.live },
          wLamp,
          wGlow,
          wScans: { value: m.props ? 1 : 0 },
          ...wake.uniforms,
        },
        shared,
        () => ctx.quality === 'high',
      )
      if (kind === 'outside' || kind === 'above') b.side = THREE.DoubleSide
      const list = materials.get(home)
      if (list) list.push(b)
      else materials.set(home, [b])
      mat = b
    }
    const mesh = new THREE.Mesh(g, mat)
    mesh.name = m.name + (m.props ? ' scans' : '')
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = !!door
    if (kind === 'glass') mesh.renderOrder = 2.55
    if (kind === 'outside' || kind === 'above' || (zone && !door)) {
      const lists = thin
          ? [
              list,
              ...thin
                .find(q => q.name === m.name && q.props === m.props)!
                .levels.map(([o, n]) => new Uint32Array(less!, 4 + brief + o * 4, n * 3)),
            ]
          : [list],
        p = g.getAttribute('position').array
      const length = lists.reduce((n, l) => n + l.length * 2, 0),
        every = m.short ? new Uint16Array(length) : new Uint32Array(length)
      let from = 0
      const kinds = lists.map(l =>
        ([0, 2] as const).map(axis => {
          const part = every.subarray(from, from + l.length)
          part.set(l)
          const slices = slice(p, part, axis)
          for (const s of slices) s.start += from
          from += l.length
          return slices
        }),
      )
      g.setIndex(new THREE.BufferAttribute(every, 1))
      g.setDrawRange(0, list.length)
      pieces.push({ room: m.name, mesh, whole: list.length, kinds })
    }
    let into = zones.get(m.name)
    if (!into) {
      into = new THREE.Group()
      into.name = m.name
      zones.set(m.name, into)
      building.add(into)
    }
    into.add(mesh)
    if (door) {
      const d = DOORS.find(q => q.id === door)!
      doors.set(door, {
        mesh: into,
        zone: d.zone,
        open: false,
        now: 0,
        opening: OPENINGS.find(o => o.door === door)!.box,
        way:
          door === 'freezer-door'
            ? new THREE.Vector3(-d.w * 0.985, 0, 0)
            : door === 'net-gate'
              ? new THREE.Vector3(d.w * 0.985, 0, 0)
              : new THREE.Vector3(0, d.h * 0.985, 0),
      })
    }
  }
  releaseBytes(assets, phone ? 'world/phone/cannery.bin' : 'world/cannery.bin')
  if (less) releaseBytes(assets, 'world/rooms-thin.bin')
  const words = signs(paint.texture, shared)
  building.add(words)
  scene.add(building)
  const sea = createSea(ctx, sky.texture, shared, toMoon)
  scene.add(sea.group)
  const lamps = createLamps(ctx, power, age)
  scene.add(lamps.group)
  const colours = createGlowList(ctx, power, shared),
    glowing = createGlows(colours.list, shared)
  const air = createAir(shared, wTide)
  scene.add(air.group)
  const signals = createSignals(ctx, shared)
  scene.add(signals.group)
  const feet = createFeet(ctx)
  const left = createTraces(wAge),
    wFog = { value: 0 },
    leaks = createLeaks(shared, wFog),
    wet = createWet(ctx, left.map, shared)
  scene.add(feet.mesh, left.mesh, leaks.mesh, wet.mesh)
  const life = createLife(ctx, shared)
  scene.add(life.group)
  const night = createNight(shared)
  scene.add(night.group)
  const plates = await painted
  scene.add(plates.group)
  const live = [
    words,
    zones.get('glass')!,
    air.group,
    signals.group,
    feet.mesh,
    left.mesh,
    leaks.mesh,
    wet.mesh,
    life.group,
    night.windows,
    ...sea.water,
  ]
  let hidden: boolean[] | null = null

  let seen: THREE.WebGLRenderTarget[] = []
  function settle() {
    renderer.initTexture(shines.texture)
    for (const m of shines.texture.mipmaps) (m as { data: unknown }).data = null
    for (const t of seen) t.dispose()
    seen = shines.plain(renderer)
    scene.environment = seen[3].texture
  }
  settle()
  const range: [number, number] = [0, 0],
    sight = createSight()
  const fit = (p: (typeof pieces)[number], part: Part, kind: number) => {
    let least = Infinity
    for (const slices of p.kinds[Math.min(kind, p.kinds.length - 1)]) {
      sight.range(slices, part, range)
      const n = range[1] - range[0]
      if (n < least) {
        least = n
        p.mesh.geometry.setDrawRange(range[0], n)
      }
    }
  }
  const through = (id: string, from: string) => {
    const d = doors.get(id)!
    return id === 'net-gate' || d.now > 0.001 || from !== d.zone || !!ctx.rules?.openDoors.has(id)
  }
  const around = (side: THREE.PerspectiveCamera) => {
    const was = building.children.map(o => [o, o.visible] as const),
      cut = pieces.map(p => ({ ...p.mesh.geometry.drawRange })),
      panes: THREE.Object3D[] = []
    building.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if (m?.transparent && o.visible) {
        o.visible = false
        panes.push(o)
      }
    })
    sight.look(side, through, false, side.far)
    for (const [k, z] of zones) {
      const d = k.startsWith('door:') ? doors.get(k.slice(5)) : null
      z.visible = d ? d.now === 0 : sight.parts.has(k)
    }
    for (const p of pieces) {
      const part = sight.parts.get(p.room)
      if (part) fit(p, part, WHOLE)
    }
    return {
      what: building,
      done() {
        for (const [o, v] of was) o.visible = v
        pieces.forEach((p, i) => p.mesh.geometry.setDrawRange(cut[i].start, cut[i].count))
        for (const o of panes) o.visible = true
      },
    }
  }
  glowing.draw(renderer, Infinity, around)
  let returns = 0
  ctx.bus?.on('graphics:restored', back => {
    const mine = ++returns
    back.wait(
      Promise.all(
        [surfaces, props, lightA, lightB, lightC, sky, paint, shines, plates].map(p => next(() => p.fill())),
      ).then(() => {
        if (mine === returns && !renderer.getContext().isContextLost()) {
          settle()
          glowing.renew()
        }
      }),
    )
  })
  ctx.bus?.on('quality', () => {
    for (const list of materials.values()) for (const m of list) m.needsUpdate = true
  })

  const move = (d: { now: number; opening: Space }, now: number) => {
    if ((d.now === 0) !== (now === 0)) glowing.renew(d.opening)
    d.now = now
  }

  const fog = new THREE.FogExp2(0x070c10, 0.012)
  scene.fog = fog
  scene.background = null
  const eye = createEye(ctx.camera, fog)
  let tide = 0
  let cutTo = false
  function place(dt: number, cut: boolean, drawing: boolean) {
    cutTo ||= cut
    eye.place(dt, tide, cut, drawing)
    lamps.frame(dt, eye.zone, cut)
    sea.follow(eye.at, eye.density)
    const env = seen[ZONES.findIndex(z => z.id === eye.zone)] ?? seen[3]
    if (env) scene.environment = env.texture
  }
  const rooms = [...zones].filter(([k]) => k === 'outside' || k === 'above' || ZONES.some(z => z.id === k)),
    leaves = [...zones].filter(([k]) => k.startsWith('door:'))
  const inPicture = (zone: string) => zones.get(zone)!.visible
  function show(camera: THREE.Camera): boolean {
    if (eye.jumped()) place(0, true, true)
    const every = all()
    sight.look(camera, through, camera !== ctx.camera)
    for (const [k, g] of rooms) g.visible = every || sight.parts.has(k)
    for (const p of pieces) {
      if (every) {
        p.mesh.geometry.setDrawRange(0, p.whole)
        continue
      }
      const part = sight.parts.get(p.room)
      if (part) fit(p, part, camera !== ctx.camera ? WET : sight.near.get(p.room)! > FAR ? AFAR : WHOLE)
    }
    const open = every ? ALL : sight.parts.get('outside')
    sea.group.visible = !!open
    if (open) sea.part.fromArray(open)
    if (camera === ctx.camera) {
      life.show(inPicture, eye.zone)
      leaks.show(inPicture)
      wFog.value = fog.density
      night.show(every || sight.parts.has('above'), fog.density)
    }
    if (camera === ctx.camera) {
      const still = plates.show(every)
      if (hidden && !still) {
        live.forEach((o, i) => {
          o.visible = hidden![i]!
        })
        hidden = null
      }
      if (still) {
        hidden ??= live.map(o => o.visible)
        for (const o of live) o.visible = false
        for (const [, g] of rooms) g.visible = false
        sea.group.visible = night.group.visible = true
      }
    }
    for (const [, g] of leaves) g.visible = !ctx.stations
    const fresh = cutTo
    if (camera === ctx.camera && cutTo) {
      lamps.renew()
      cutTo = false
    }
    return fresh
  }

  return {
    building,
    glows: {
      list: colours.list,
      glsl: GLOW,
      count: GLOWS,
      uniforms: {
        gAt: shared.gAt,
        gLight: shared.gLight,
        gWay: shared.gWay,
        gFrom: shared.gFrom,
        gFar: shared.gFar,
      },
    },
    open() {
      sea.group.visible = true
      sea.part.set(-1, -1, 1, 1)
      for (const p of pieces) p.mesh.geometry.setDrawRange(0, p.whole)
      return [building, sea.group]
    },
    step(dt, level) {
      tide = level
      age.step(dt)
      lamps.step(dt, level)
      life.step(dt, level)
      wet.step()
      for (const d of doors.values()) if (d.now !== Number(d.open)) move(d, d.open ? Math.min(1, d.now + dt / 1.5) : 0)
    },
    frame(dt, alpha) {
      time.value = ctx.now + alpha / 60
      wTide.value = tide
      wAge.value = age.now
      wake.frame(time.value)
      for (const d of doors.values()) {
        const k = d.now * d.now * (3 - 2 * d.now)
        d.mesh.position.copy(d.way).multiplyScalar(k)
      }
      place(dt, eye.jumped(), false)
      flash.value = lamps.sky
      signals.frame(time.value, tide, life.gust)
      colours.frame()
      glowing.frame()
      glowing.draw(renderer, 1, around)
      for (const [u, z] of lit) u.value.copy(power[z])
      life.frame(alpha, eye.zone)
      air.frame(dt, ctx)
      feet.frame(eye.at, fog.density)
      left.frame()
      wet.frame(time.value, fog.density)
      sea.frame(WATER.calm + (WATER.high - WATER.calm) * tide + life.creep, tide)
    },
    reset() {
      life.reset()
      wet.reset()
      wake.reset()
      lamps.reset()
      age.reset()
      tide = 0
      for (const d of doors.values()) {
        d.open = false
        move(d, 0)
      }
    },
    setDoor(id, open, at_once) {
      const d = doors.get(id)
      if (d) {
        d.open = open
        if (at_once || !open) move(d, Number(open))
      }
    },
    dispose() {
      for (const t of [
        surfaces.color,
        surfaces.shape,
        props.color,
        props.shape,
        lightA.texture,
        lightB.texture,
        lightC.texture,
        sky.texture,
        paint.texture,
        shines.texture,
        probes,
        shared.wGrain?.value as THREE.Texture | undefined,
      ])
        t?.dispose()
      for (const rt of seen) rt.dispose()
      seen = []
      mirror.target.dispose()
      glowing.dispose()
      plates.dispose()
    },
  }
}
