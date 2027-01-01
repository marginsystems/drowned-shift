import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type Hit, type Surface, type WeaponId, type World } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { BIG, CLEAR, CLOSE, createFx, SHOT, VEIL, wetAt } from '../../src/fx/index.ts'
import { FILM } from '../../src/fx/film.ts'
import { MOMENTS } from '../../src/fx/moments.ts'

const floor = {
  ray: (o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null =>
    d.y < 0 && o.y / -d.y <= max
      ? {
          point: o.clone().addScaledVector(d, o.y / -d.y),
          normal: new THREE.Vector3(0, 1, 0),
          distance: o.y / -d.y,
          surface: 'concrete',
        }
      : null,
} as unknown as World

it('leaves the middle of the eye free of water, on every screen', () => {
  for (const aspect of [0.45, 0.75, 4 / 3, 1.6, 2.2]) {
    const all = Array.from({ length: 41 }, (_, i) => wetAt(i / 20 - 1, aspect)),
      far = all.map(Math.abs)
    expect(Math.min(...far)).toBeCloseTo(aspect < 1 ? aspect / 4 : CLEAR)
    expect(Math.max(...far), 'on the screen').toBeLessThanOrEqual(aspect / 2 + 1e-9)
    expect(all.filter(x => x < 0).length).toBeGreaterThan(15)
    expect(all.filter(x => x > 0).length).toBeGreaterThan(15)
  }
  expect(wetAt(-0.5, 1.6)).toBeCloseTo(-wetAt(0.5, 1.6))
})
describe('what answers an event', () => {
  async function room() {
    let fx: ReturnType<typeof createFx> | undefined = undefined as never
    const bus = createBus(),
      scene = new THREE.Scene(),
      at = { zone: 'packing' }
    const player = {
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      yaw: 0,
      health: 100,
      maxHealth: 100,
      alive: true,
      eye: (o: THREE.Vector3) => o.set(0, 1.65, 0),
      look: (o: THREE.Vector3) => o.set(0, 0, -1),
    }
    const ctx = {
      bus,
      scene,
      camera: new THREE.PerspectiveCamera(),
      renderer: {
        capabilities: {},
        getContext: () => ({ getInternalformatParameter: () => [4] }),
        getDrawingBufferSize: (o: THREE.Vector2) =>
          o
            .set(1470, 800)
            .multiplyScalar(fx?.ratio(1470, 800, 2) ?? 1)
            .floor(),
      },
      quality: 'high',
      settings: { gore: true, quality: 'high' },
      now: 0,
      player,
      weapons: {
        aiming: 0,
        stats: {
          sidearm: { rpm: 400 },
          carbine: { rpm: 390 },
          smg: { rpm: 840 },
          lmg: { rpm: 560 },
          lever: { rpm: 76 },
          pump: { rpm: 72 },
        },
      },
      rules: { special: null, phase: 'slack' },
      zombies: { alive: 0, list: [] },
      world: { ...floor, light() {}, zoneAt: () => at.zone } as { glows?: unknown } & Record<string, unknown>,
    }
    fx = createFx(ctx as unknown as Ctx)
    await fx.init()
    fx.reset()
    const m = new THREE.Matrix4()
    return {
      bus,
      fx,
      at,
      quality: () => ctx.quality,
      time: () =>
        ((scene.getObjectByName('fx:particles') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.time!
          .value as number,
      settings: ctx.settings as { gore: boolean; quality: string; fewerFlashes?: boolean; cinematic?: boolean },
      grains: (scene.getObjectByName('fx:particles') as THREE.Mesh).geometry,
      smoke: (scene.getObjectByName('fx:particles') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material
        .uniforms.light!.value as THREE.Color,
      lamps: scene.children.filter(o => o instanceof THREE.PointLight) as THREE.PointLight[],
      world: ctx.world,
      dust: () => (scene.getObjectByName('fx:particles') as THREE.Mesh).material as THREE.ShaderMaterial,
      flares: () =>
        ((scene.getObjectByName('fx:particles') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.flares!
          .value as THREE.Vector4[],
      step() {
        ctx.now += STEP
        fx.step(STEP)
      },
      /** The clock is set, as a new game does it. */
      from(now: number) {
        ctx.now = now
        fx.reset()
      },
      run(seconds: number) {
        for (let i = seconds / STEP; i-- > 0;) {
          ctx.now += STEP
          fx.step(STEP)
        }
        fx.frame(STEP, 1)
      },
      lying(name: string) {
        const mesh = scene.getObjectByName('fx:' + name) as THREE.InstancedMesh
        let n = 0
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m)
          if (m.elements[0] || m.elements[1] || m.elements[2]) n++
        }
        return n
      },
      marks() {
        const d = (scene.getObjectByName('fx:marks') as THREE.Mesh).geometry.getAttribute(
          'i0',
        ) as THREE.InterleavedBufferAttribute
        let n = 0
        for (let i = 0; i < d.count; i++) if (d.getW(i)) n++
        return n
      },
    }
  }
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
    shot = { origin: at(0, 1.65, 0), dir: at(0, 0, -1), muzzle: at(0.1, 1.5, -0.5) }
  it('begins anew each time quality is set to auto, also from high to high', async () => {
    const r = await room(),
      size = () => r.fx.ratio(1470, 800, 2)
    r.settings.quality = 'auto'
    const first = size()
    expect(first).toBeLessThan(2)
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    for (let i = 0; i < 40; i++) {
      r.fx.frame(0.04, 1)
      size()
    }
    expect(size()).toBeLessThan(first)
    r.settings.quality = 'high'
    expect(size()).toBe(2)
    r.settings.quality = 'auto'
    expect(size()).toBe(first)
  })
  it('changes nothing but the size of the picture in a slow run, neither the quality nor the samples', async () => {
    const r = await room(),
      seen = new Set<string>(),
      size = () => r.fx.ratio(1470, 800, 2)
    r.settings.quality = 'auto'
    let sizes = 0,
      last = size()
    r.bus.on('quality', () => {
      throw new Error('another quality in play')
    })
    r.fx.resize()
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    let seed = 3
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 4000; i++) {
      r.fx.frame(0.04 + dice() * 0.05, 1)
      const now = size()
      if (now !== last) {
        last = now
        sizes++
        r.fx.resize()
      }
      seen.add(`${r.quality()} ${r.fx.target.samples}`)
    }
    expect(sizes).toBeGreaterThan(0)
    expect(seen.size).toBe(1)
    expect(r.fx.target.samples).toBe(4)
    expect(r.fx.wish).toBe('low')
    r.settings.quality = 'high'
    expect(r.fx.wish).toBeNull() // by hand it stays what it is
  })
  it('throws a case out where the gun says, and none when it says nothing', async () => {
    const r = await room()
    r.bus.emit('weapon:fire', { weapon: 'lever', ...shot })
    r.run(0.5)
    expect(r.lying('brass')).toBe(0)
    r.bus.emit('weapon:cycle', { weapon: 'lever', eject: at(0.2, 1.5, -0.3) })
    r.run(0.05)
    expect(r.lying('brass')).toBe(1)
    r.bus.emit('weapon:fire', { weapon: 'smg', ...shot, eject: at(0.2, 1.5, -0.3) })
    r.run(0.05)
    expect(r.lying('brass')).toBe(2)
    r.bus.emit('weapon:cycle', { weapon: 'pump', eject: at(0.2, 1.5, -0.3) })
    r.run(0.05)
    expect(r.lying('shell')).toBe(1)
    r.fx.reset()
    r.run(0.05)
    expect(r.lying('brass')).toBe(0)
  })
  it('lights the room with an explosion, burns the floor, and goes dark again', async () => {
    const r = await room(),
      lamps = r.lamps.length
    r.bus.emit('blast', { at: at(0, 0.6, -5), radius: 3.5, weapon: 'flare' })
    r.run(0.05)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeGreaterThan(50)
    expect(r.marks()).toBeGreaterThan(0)
    r.run(2)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeGreaterThan(2) // the fire on the floor
    r.run(3)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeLessThan(0.01)
    expect(r.lamps.length).toBe(lamps)
  })
  it('lights the room with the first shot after a rest, whatever the gun, and keeps one light on beside it for as long as a burst lasts', async () => {
    const r = await room(),
      bright = () => {
        r.fx.frame(STEP, 1)
        return Math.max(...r.lamps.map(l => l.intensity))
      },
      light = (weapon: WeaponId, rest: number) => {
        r.run(rest)
        r.bus.emit('weapon:fire', { weapon, ...shot })
        return bright()
      }
    for (const [fast, every] of [
      ['smg', 4],
      ['lmg', 6],
      ['sidearm', 9],
      ['carbine', 9],
    ] as const) {
      expect(light(fast, 1), fast).toBeCloseTo(SHOT.first)
      for (let i = 0; i < every; i++) {
        r.run(STEP)
        expect(bright(), fast).toBeGreaterThan(SHOT.burst * SHOT.keep * 0.95)
      }
      // From shot to shot it may sink by a fifth and no more. It is back in full with every shot, and nothing caps that: it is a flash on nearly white
      // things only, which tools/flashes.ts counts.
      for (let n = 0; n < 12; n++)
        for (let i = 0; i < every; i++) {
          if (i) r.run(STEP)
          else {
            r.run(STEP)
            r.bus.emit('weapon:fire', { weapon: fast, ...shot })
          }
          const now = bright()
          expect(now, fast).toBeLessThanOrEqual(SHOT.burst + 1e-6)
          expect(now, fast).toBeGreaterThan(SHOT.burst * SHOT.keep * 0.95)
        }
      r.run(0.5)
      expect(bright(), fast).toBe(0)
    }
    // However one pulls the trigger, it does not go on from dark more than twice a second. The flutter inside a burst is smaller than what counts here.
    for (const fast of ['smg', 'sidearm', 'carbine', 'lmg'] as const)
      for (const gap of [5, 11, 13, 15, 18, 21, 26]) {
        r.fx.reset()
        let was = 0,
          up = 0
        const rises: number[] = []
        for (let i = 0; i < 240; i++) {
          r.run(STEP)
          if (i % gap === 0) r.bus.emit('weapon:fire', { weapon: fast, ...shot })
          const now = bright()
          if (now > was + 0.5 && now > SHOT.quick) {
            up++
            rises.push(i)
          }
          was = now
        }
        expect(up, `${fast} every ${gap}`).toBeGreaterThan(0)
        for (let i = 2; i < rises.length; i++)
          expect(rises[i]! - rises[i - 2]!, `${fast} every ${gap}`).toBeGreaterThanOrEqual(59)
      }
    r.fx.reset()
    for (const slow of ['lever', 'pump'] as const) expect(light(slow, 0.8), slow).toBeCloseTo(SHOT.slow)
    // Another gun in the hand is no rest, and a new run is one.
    expect(light('smg', 0.3)).toBeCloseTo(SHOT.quick)
    expect(light('pump', 0.15)).toBeCloseTo(SHOT.quick)
    r.fx.reset()
    expect(light('smg', 0)).toBeCloseTo(SHOT.first)
    // Measured in pictures of the built game: with more than this, or more often, it is over the limit of WCAG 2.3.1, see docs/STATUS.md.
    expect(SHOT.rest).toBeGreaterThanOrEqual(0.5)
    expect(SHOT.quick).toBeLessThanOrEqual(0.18)
    expect(SHOT.keep).toBeGreaterThanOrEqual(0.8)
    expect(SHOT.burst).toBeLessThanOrEqual(2)
    r.run(0.5)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBe(0)
  })
  it('does not burn a patch into a close wall with rapid fire, and leaves a single shot its own light', async () => {
    const r = await room(),
      on = (weapon: WeaponId, rest: number) => {
        r.run(rest)
        r.bus.emit('weapon:fire', { weapon, ...shot })
        r.fx.frame(STEP, 1)
        const l = r.lamps.find(l => l.intensity > 0)!
        return { near: l.intensity * 0.2 ** -l.decay, far: l.intensity * 2 ** -l.decay, blue: l.color.b / l.color.r }
      }
    const lever = on('lever', 1),
      smg = on('smg', 0.1),
      again = on('lever', 1)
    expect(smg.near / smg.far).toBeLessThan(2)
    expect(smg.blue).toBeGreaterThan(0.5)
    expect(again).toEqual(lever)
    expect(lever.near / lever.far).toBeGreaterThan(10)
  })
  it('throws stones out of a wall and wood out of wood, and nothing with weight out of metal, and they stay for a while', async () => {
    const hit = (
      r: Awaited<ReturnType<typeof room>>,
      surface: 'brick' | 'concrete' | 'wood' | 'metal',
      weapon: WeaponId,
      n: number,
    ) => {
      for (let i = 0; i < n; i++)
        r.bus.emit('weapon:impact', { point: at(0, 1.5, -3), normal: at(0, 0, 1), surface, weapon })
    }
    for (const [surface, bit] of [
      ['brick', 'stone'],
      ['concrete', 'stone'],
      ['wood', 'plank'],
      ['metal', ''],
    ] as const) {
      const r = await room()
      hit(r, surface, 'sidearm', 4)
      r.run(3)
      for (const name of ['stone', 'plank']) expect(r.lying(name) > 0, `${surface}: ${name}`).toBe(name === bit)
      expect(r.marks(), 'and a hole for each').toBe(4)
      r.run(26)
      expect(r.lying('stone') + r.lying('plank')).toBe(0)
    }
  })
  it('leaves room in the pool, for a fast gun held on a wall and for the pellets of a shell', async () => {
    const r = await room(),
      d = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data,
      start = () => r.fx.reset(),
      hit = (weapon: WeaponId) =>
        r.bus.emit('weapon:impact', { point: at(0, 1.5, -3), normal: at(0, 0, 1), surface: 'brick', weapon })
    const alive = () => {
      const now = r.time()
      let n = 0
      for (let i = 0; i < d.count; i++) {
        const o = i * d.stride
        if (d.array[o + 7]! > 0 && d.array[o + 3]! + d.array[o + 7]! > now) n++
      }
      return n
    }
    start()
    for (let i = 0; i < 60; i++) {
      hit('smg')
      r.run(1 / 15)
    }
    expect(alive(), 'of 1400').toBeLessThan(500)
    expect(alive()).toBeGreaterThan(100)
    start()
    for (let i = 0; i < 8; i++) hit('pump')
    r.fx.frame(STEP, 1)
    expect(alive()).toBeLessThan(140)
  })
  it('gives as much dust in the next game, however long the last one was', async () => {
    const r = await room(),
      d = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data,
      cover = () => {
        let a = 0
        for (let i = 0; i < d.count; i++) if (d.array[i * d.stride + 7]! > 0) a += d.array[i * d.stride + 11]!
        return a
      }
    const game = (from: number) => {
      r.from(from)
      r.bus.emit('weapon:impact', { point: at(0, 1.5, -3), normal: at(0, 0, 1), surface: 'brick', weapon: 'smg' })
      return cover()
    }
    const first = game(0)
    expect(first).toBeGreaterThan(1)
    game(3600)
    expect(game(0)).toBeCloseTo(first)
  })
  it('lights them with the lamps of the world, which are there only after its own start', async () => {
    const r = await room(),
      far = { value: null }
    r.fx.frame(0, 1)
    expect(r.dust().defines.LAMPS).toBeUndefined()
    r.world.glows = { list: [], count: 8, glsl: '/* the lamps */', uniforms: { gFar: far } }
    const built = r.dust().version
    r.fx.frame(0, 1)
    r.fx.frame(0, 1)
    const m = r.dust()
    expect(m.defines.LAMPS).toBe(8)
    expect(m.vertexShader.split('/* the lamps */').length).toBe(2)
    expect(m.uniforms.gFar).toBe(far)
    expect(m.version).toBe(built + 1)
  })
  it('lights dust and blood with what flares up, and leaves them alone once it is over', async () => {
    const r = await room()
    r.fx.frame(STEP, 1)
    expect(r.flares().every(f => f.w === 0)).toBe(true)
    r.bus.emit('weapon:fire', { weapon: 'lever', ...shot })
    r.fx.frame(STEP, 1)
    expect(r.flares()[0]!.w).toBeCloseTo(SHOT.slow)
    expect(r.flares()[0]!.z).toBeCloseTo(-0.62)
    r.run(0.4)
    expect(r.flares()[0]!.w).toBe(0)
  })
  it('never fills the view with the glow of a hit on metal or with the flash at the muzzle, however close they are', async () => {
    const r = await room(),
      data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data,
      eye = at(0, 1.65, 0)
    // The largest thing that glows and is no spark: its size at the end, from the middle to the edge, as a part of its distance.
    const widest = (then: () => void) => {
      r.fx.reset()
      then()
      let most = 0
      for (let i = 0; i < data.count; i++) {
        const o = i * data.stride,
          d = data.array
        if (d[o + 7]! > 0 && d[o + 20]! && !d[o + 18])
          most = Math.max(most, d[o + 13]! / eye.distanceTo(at(d[o]!, d[o + 1]!, d[o + 2]!)))
      }
      return most
    }
    const hit = (z: number) =>
        widest(() =>
          r.bus.emit('weapon:impact', { point: at(0, 1.65, -z), normal: at(0, 0, 1), surface: 'metal', weapon: 'smg' }),
        ),
      fire = (z: number) => widest(() => r.bus.emit('weapon:fire', { weapon: 'smg', ...shot, muzzle: at(0, 1.65, -z) }))
    expect(hit(6)).toBeGreaterThan(0.02)
    expect(hit(3.1) / hit(6)).toBeGreaterThan(1.8)
    for (const z of [2, 1, 0.42, 0.2]) expect(hit(z), `${z} m`).toBeCloseTo(hit(3.02), 3)
    expect(fire(0.8)).toBeLessThan(fire(CLOSE.arm))
    for (const z of [0.4, 0.33, 0.2]) expect(fire(z) / fire(CLOSE.arm), `${z} m`).toBeCloseTo(z / CLOSE.arm, 1)
    // And fewer sparks, but some.
    const sparks = (z: number) => {
      hit(z)
      let n = 0
      for (let i = 0; i < data.count; i++)
        if (data.array[i * data.stride + 7]! > 0 && data.array[i * data.stride + 18]) n++
      return n
    }
    expect(sparks(6)).toBe(9)
    expect(sparks(1.25)).toBe(9)
    expect(sparks(0.42)).toBeLessThan(5)
    expect(sparks(0.42)).toBeGreaterThan(2)
    r.settings.fewerFlashes = true
    expect(hit(0.42)).toBe(0)
    expect(hit(6)).toBe(0)
  })
  it('lights a wall right in front of a fast gun less, and has a smaller flame there, but not for a slow gun', async () => {
    const r = await room(),
      data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data
    // far: from the muzzle to the wall. The muzzle is 60 cm in front of the eye.
    const fire = (weapon: WeaponId, far: number) => {
      const wall = far + 0.6
      r.world.ray = () => ({ point: at(0, 1.65, -wall), normal: at(0, 0, 1), distance: wall, surface: 'brick' })
      r.fx.reset()
      let flame = 0
      for (let n = 0; n < 12; n++) {
        r.fx.reset()
        r.bus.emit('weapon:fire', { weapon, ...shot, muzzle: at(0, 1.65, -0.6) })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (d[o + 7]! > 0 && d[o + 20]! && !d[o + 18] && d[o + 8]! > 1) flame = Math.max(flame, d[o + 13]!)
        }
      }
      r.fx.frame(STEP, 1)
      return { flame, light: Math.max(...r.lamps.map(l => l.intensity)) }
    }
    for (const fast of ['smg', 'lmg'] as const) {
      const free = fire(fast, 6),
        near = fire(fast, 0.9),
        touching = fire(fast, 0.3),
        inside = fire(fast, -0.2)
      expect(free.light).toBeCloseTo(SHOT.first)
      expect(fire(fast, CLOSE.wall + 0.01)).toEqual(free)
      expect(near.light / free.light).toBeCloseTo((0.9 / CLOSE.wall) ** 2)
      expect(near.flame / free.flame).toBeCloseTo(0.9 / CLOSE.wall)
      expect(touching.light / free.light).toBeCloseTo(0.25)
      expect(touching.flame / free.flame).toBeCloseTo(0.5)
      expect(inside).toEqual(touching)
    }
    expect(fire('pump', 0.9)).toEqual(fire('pump', 6))
    r.settings.fewerFlashes = true
    expect(fire('smg', 0.9)).toEqual(fire('smg', 6))
  })
  it('holds back the bits and the sparks of a wall close to the eye, and leaves them as they are further away', async () => {
    const r = await room(),
      data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data
    // Of twenty hits: how many bits (they whirl) and sparks (they are drawn long) there are, how large a bit is, and how fast the fastest one comes at the eye.
    const hits = (z: number, surface: Surface) => {
      let bits = 0,
        sparks = 0,
        size = 0,
        fast = 0
      for (let j = 0; j < 20; j++) {
        r.fx.reset()
        r.bus.emit('weapon:impact', { point: at(0, 1.65, -z), normal: at(0, 0, 1), surface, weapon: 'smg' })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (!(d[o + 7]! > 0)) continue
          if (d[o + 17]! > 10) {
            bits++
            size = Math.max(size, d[o + 12]!)
            fast = Math.max(fast, d[o + 6]!)
          } else if (d[o + 18]) sparks++
        }
      }
      return { bits, sparks, size, fast }
    }
    for (const surface of ['brick', 'concrete'] as Surface[]) {
      const far = hits(6, surface),
        edge = hits(CLOSE.dust + 0.03, surface),
        near = hits(0.9, surface)
      expect(far.bits).toBe(180)
      expect(edge.bits).toBe(180)
      expect(far.sparks).toBe(40)
      expect(edge.size).toBeCloseTo(far.size)
      expect(near.bits).toBeLessThan(80)
      expect(near.bits).toBeGreaterThan(20)
      expect(near.size / far.size).toBeCloseTo(0.9 / CLOSE.dust, 1)
      expect(near.fast).toBeLessThan(far.fast * 0.45)
      expect(hits(0.4, surface).sparks).toBeLessThan(30)
    }
  })
  it('never fills the view with the dust of a wall, however close it is', async () => {
    const r = await room(),
      data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data
    // Dust neither glows nor whirls. As parts of the distance to the wall: how large a puff gets, and how far it comes towards the eye.
    const dust = (z: number, surface: Surface, calm: boolean) => {
      r.settings.fewerFlashes = calm
      let size = 0,
        way = 0,
        n = 0
      for (let j = 0; j < 20; j++) {
        r.fx.reset()
        r.bus.emit('weapon:impact', { point: at(0, 1.65, -z), normal: at(0, 0, 1), surface, weapon: 'sidearm' })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (d[o + 7]! > 0 && !d[o + 20]! && d[o + 17]! < 2) {
            n++
            size = Math.max(size, d[o + 13]! / z)
            way = Math.max(way, d[o + 6]! / d[o + 15]! / z)
          }
        }
      }
      expect(n).toBeGreaterThan(100)
      return { size, way }
    }
    for (const surface of ['brick', 'concrete', 'wood'] as Surface[])
      for (const calm of [false, true]) {
        const far = dust(CLOSE.dust + 0.03, surface, calm)
        expect(far.size).toBeGreaterThan(0.1)
        expect(far.way).toBeLessThan(0.35)
        for (const z of [1.5, 0.8, 0.36, 0.2]) {
          const near = dust(z, surface, calm)
          expect(near.size, `${surface} ${z} m`).toBeLessThan(far.size * 1.12)
          expect(near.way, `${surface} ${z} m`).toBeLessThan(far.way * 1.25)
        }
      }
  })
  it('has a flash for who wants fewer flashes that is small whatever the gun, however large the flame is in normal play', async () => {
    const r = await room(),
      data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data
    const largest = (weapon: WeaponId) => {
      let most = 0
      for (let n = 0; n < 12; n++) {
        r.fx.reset()
        r.bus.emit('weapon:fire', { weapon, ...shot, muzzle: at(0, 1.65, -3) })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (d[o + 7]! > 0 && d[o + 20]! && !d[o + 18] && d[o + 8]! > 1) most = Math.max(most, d[o + 13]!)
        }
      }
      return most
    }
    const guns: WeaponId[] = ['smg', 'lmg', 'sidearm', 'pump'],
      full = guns.map(largest)
    r.settings.fewerFlashes = true
    const calm = guns.map(largest)
    for (const size of calm) expect(size).toBeLessThan(0.0675)
    for (const [i, size] of full.entries()) expect(size, guns[i]).toBeGreaterThan(calm[i]! * 1.3)
    // The Netmender has a smaller flame than the other fast guns in normal play, and only there: this keeps it under the limit next to the boiler.
    expect(full[0]! / full[2]!).toBeCloseTo(0.85)
    expect(calm[0]).toBeCloseTo(calm[2]!)
  })
  it('does not light the room with a shot or an explosion for who wants fewer flashes, and follows the setting in the middle of a run', async () => {
    const r = await room(),
      light = () => {
        r.fx.frame(STEP, 1)
        return Math.max(...r.lamps.map(l => l.intensity))
      }
    r.settings.fewerFlashes = true
    for (const weapon of ['sidearm', 'smg', 'pump'] as const) {
      r.bus.emit('weapon:fire', { weapon, ...shot })
      expect(light(), weapon).toBe(0)
    }
    r.bus.emit('blast', { at: at(0, 0.6, -5), radius: 3.5, weapon: 'flare' })
    r.run(0.05)
    expect(light()).toBeLessThan(16)
    expect(r.marks()).toBeGreaterThan(0)
    r.run(2)
    expect(light()).toBeGreaterThan(2) // The floor still burns, or one walks into it.
    r.run(3)
    r.settings.fewerFlashes = false
    r.bus.emit('weapon:fire', { weapon: 'pump', ...shot })
    expect(light()).toBeCloseTo(SHOT.slow)
  })
  it('slows down for the end of a tide, Second Wind and the end of a run, but not for who turned that off, and hit stop stays', async () => {
    const r = await room(),
      least = (tell: () => void) => {
        r.fx.reset()
        tell()
        let low = 1
        for (let i = 0; i < 60; i++) {
          r.fx.frame(STEP, 1)
          low = Math.min(low, r.fx.timeScale)
        }
        return low
      }
    const all = [
      () => {
        r.bus.emit('tide:clear', { tide: 1, slack: 7 })
        r.bus.emit('moment', { kind: 'last', at: at(0, 1, -6), id: 4, safe: false })
      },
      () => r.bus.emit('player:down', { revives: true }),
      () => r.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 }),
    ]
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    r.settings.cinematic = true
    for (const tell of all) expect(least(tell)).toBeLessThan(0.4)
    r.settings.cinematic = false
    for (const tell of all) expect(least(tell)).toBe(1)
    r.fx.takeStop()
    r.fx.hitStop(0.04)
    expect(r.fx.takeStop()).toBe(0.04)
    expect(r.fx.shot).toBeNull()
    // Turned off in the middle of it, it ends with the next frame.
    r.settings.cinematic = true
    r.fx.reset()
    all[0]!()
    for (let i = 0; i < 12; i++) r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBeLessThan(0.4)
    r.settings.cinematic = false
    r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBe(1)
  })
  it('is slow while the player falls at the end of a run, and does not keep them waiting after that', async () => {
    const r = await room(),
      over = { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 }
    // As main.ts does it: steps by the time scale, and the end screen after 2.6 s of the game.
    const die = (cinematic: boolean, twice = false) => {
      r.settings.cinematic = cinematic
      r.fx.reset()
      r.bus.emit('screen', { screen: 'play', from: 'menu' })
      r.fx.frame(STEP, 1)
      r.bus.emit('run:over', over)
      const start = r.time(),
        scales: number[] = []
      let left = 0
      while (r.time() - start < 2.6 - 1e-6 && scales.length < 1200) {
        if (twice && scales.length === 90) r.bus.emit('run:over', over)
        left += r.fx.timeScale
        while (left >= 1) {
          left--
          r.step()
        }
        r.fx.frame(STEP, 1)
        scales.push(r.fx.timeScale)
      }
      return scales
    }
    const s = die(true)
    expect(s.length * STEP).toBeGreaterThan(3.5)
    expect(s.length * STEP).toBeLessThan(4)
    expect(s.filter(v => v < 0.35).length * STEP).toBeGreaterThan(1)
    expect(s.at(-1)).toBe(1)
    const low = s.indexOf(Math.min(...s))
    s.forEach((v, i) => {
      if (i > low) expect(v).toBeGreaterThanOrEqual(s[i - 1]!)
      if (i) expect(Math.abs(v - s[i - 1]!)).toBeLessThan(0.04)
    })
    expect(Math.abs(die(true, true).length - s.length), 'said twice').toBeLessThan(6)
    const off = die(false)
    expect(off.length * STEP).toBeCloseTo(2.6, 1)
    expect(Math.min(...off)).toBe(1)
  })
  it('slows down for a moment, stands still longer for the biggest kills only, and waits in the pause', async () => {
    const r = await room(),
      die = {
        id: 4,
        point: at(0, 1.6, -6),
        dir: at(0, 0, -1),
        weapon: 'lever',
        part: 'head',
        by: 'gun',
        gibbed: false,
      } as const,
      moment = { kind: 'combo', at: die.point, id: 4, safe: false } as const
    const stops = (kill: object, first = true, on = true) => {
      r.settings.cinematic = on
      r.fx.reset()
      r.run(1)
      r.fx.takeStop()
      if (first) r.bus.emit('zombie:die', { ...die, ...kill })
      r.bus.emit('moment', moment)
      if (!first) r.bus.emit('zombie:die', { ...die, ...kill })
      r.fx.frame(STEP, 1)
      return r.fx.takeStop()
    }
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    for (const first of [true, false]) {
      expect(stops({}, first)).toBe(BIG.head)
      expect(stops({ part: 'torso' }, first)).toBeLessThan(0.05)
      expect(stops({}, first, false)).toBeLessThan(0.06)
    }
    const torn = { part: 'torso', gibbed: true, weapon: 'pump' }
    expect(stops({ ...torn, point: at(0, 1.4, -1.5) })).toBe(BIG.torn)
    expect(stops(torn)).toBeLessThan(0.05)
    expect(stops({ part: 'torso', by: 'blast' })).toBe(BIG.torn)
    // Two in one step: the bigger one counts, whichever comes last.
    r.settings.cinematic = true
    r.fx.reset()
    r.run(1)
    r.fx.takeStop()
    r.bus.emit('zombie:die', die)
    r.bus.emit('zombie:die', { ...die, id: 5, part: 'leg' })
    r.bus.emit('moment', { ...moment, kind: 'multi' })
    r.fx.frame(STEP, 1)
    expect(r.fx.takeStop()).toBe(BIG.head)
    for (let i = 0; i < 12; i++) r.fx.frame(STEP, 1)
    const low = r.fx.timeScale
    expect(low).toBeCloseTo(MOMENTS.multi.to)
    r.bus.emit('screen', { screen: 'pause', from: 'play' })
    for (let i = 0; i < 300; i++) r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBe(low)
    r.bus.emit('screen', { screen: 'play', from: 'pause' })
    for (let i = 0; i < 90; i++) r.fx.frame(STEP, 1)
    expect(r.fx.timeScale).toBe(1)
    // The end of the tide comes first, and must not take the moment from the kill that ended it.
    r.settings.cinematic = true
    r.fx.reset()
    r.run(1)
    r.fx.takeStop()
    r.bus.emit('zombie:die', die)
    r.bus.emit('tide:clear', { tide: 3, slack: 9 })
    r.bus.emit('moment', { ...moment, kind: 'last' })
    r.fx.frame(STEP, 1)
    expect(r.fx.takeStop()).toBe(BIG.head)
  })
  it('shows the last of a tide from outside, tells the others, and is back in the eyes with a press, a blow, the pause and a new run', async () => {
    const r = await room(),
      last = { kind: 'last', at: at(0, 1.5, -7), id: 4, safe: true } as const,
      frame = (press = false) => {
        r.fx.film(STEP, press)
        r.fx.frame(STEP, 1)
      }
    const begin = () => {
      r.settings.cinematic = true
      r.fx.reset()
      r.run(1)
      r.bus.emit('screen', { screen: 'play', from: 'menu' })
      r.bus.emit('moment', last)
      for (let i = 0; i < 40; i++) frame()
      expect(r.fx.shot).toMatchObject({ kind: 'last', seconds: FILM.seconds })
      expect(r.fx.timeScale).toBeCloseTo(MOMENTS.last.to)
    }
    begin()
    let n = 40,
      before = r.fx.timeScale
    while (r.fx.shot && n < 400) {
      frame()
      n++
      if (r.fx.shot) {
        expect(r.fx.timeScale).toBeGreaterThanOrEqual(before - 1e-9)
        before = r.fx.timeScale
      }
    }
    expect(n * STEP).toBeGreaterThan(2.5)
    expect(n * STEP).toBeLessThan(2.8)
    expect(before).toBeGreaterThan(0.95)
    expect(r.fx.timeScale).toBe(1)
    begin()
    frame(true)
    expect(r.fx.shot).toBeNull()
    expect(r.fx.timeScale).toBe(1)
    begin()
    r.bus.emit('player:hurt', { amount: 20, from: at(0, 0, 3), health: 60 } as never)
    expect(r.fx.shot).toBeNull()
    begin()
    r.bus.emit('screen', { screen: 'pause', from: 'play' })
    expect(r.fx.shot).toBeNull()
    begin()
    r.fx.reset()
    expect(r.fx.shot).toBeNull()
    expect(r.fx.timeScale).toBe(1)
  })
  it('clears the dust of the last shot away while the picture is with the one who falls, and only that', async () => {
    const r = await room(),
      veil = () => r.dust().uniforms.veil!.value as THREE.Vector2,
      frame = () => {
        r.fx.film(STEP, false)
        r.fx.frame(STEP, 1)
      }
    r.settings.cinematic = true
    r.fx.reset()
    r.run(1)
    expect(veil().x).toBe(0)
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    r.bus.emit('moment', { kind: 'last', at: at(0, 1.5, -7), id: 4, safe: true })
    const killed = r.time()
    let was = 0,
      most = 0
    for (let i = 0; i < 300 && (i < 20 || r.fx.shot); i++) {
      frame()
      most = Math.max(most, veil().x - was)
      was = veil().x
    }
    expect(r.fx.shot).toBeNull()
    expect(was).toBeCloseTo(VEIL)
    expect(most, 'no jump').toBeLessThan(0.1)
    // It does not come back with the eyes, and what is born after the cut is as thick as ever.
    r.run(0.5)
    expect(veil().x).toBeCloseTo(VEIL)
    expect(veil().y).toBeGreaterThanOrEqual(killed)
    expect(veil().y).toBeLessThan(r.time() - 0.4)
    r.fx.reset()
    expect(veil().x).toBe(0)
  })
  it('moves what flies between two steps in slow motion', async () => {
    const r = await room()
    r.settings.cinematic = true
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    r.fx.reset()
    r.run(1)
    const steps = (n: number) => {
      const out: number[] = []
      for (let i = 0; i <= n; i++) {
        r.fx.frame(STEP, i / n)
        out.push(r.time())
      }
      return out
    }
    const still = steps(4)
    expect(new Set(still).size).toBe(1) // at full speed there is a step for every picture
    r.bus.emit('moment', { kind: 'multi', at: at(0, 1, -5), safe: false })
    for (let i = 0; i < 12; i++) r.fx.frame(STEP, 0)
    const slow = steps(4)
    for (let i = 1; i < slow.length; i++) expect(slow[i]! - slow[i - 1]!).toBeCloseTo(STEP / 4)
  })
  it('lights smoke and dust by the room, half a second after the player has come in', async () => {
    const r = await room(),
      look = (zone: string) => {
        r.at.zone = zone
        r.run(0.5)
        const { r: red, g, b } = r.smoke
        return { bright: red * 0.27 + g * 0.6 + b * 0.13, warm: red / b }
      }
    const packing = look('packing'),
      boiler = look('boiler'),
      cold = look('cold')
    expect(boiler.bright).toBeLessThan(packing.bright * 0.6)
    expect(boiler.warm).toBeGreaterThan(2)
    expect(cold.warm).toBeLessThan(0.8)
    // No brighter than a white sheet in the lamp light of the room, or it seems to glow.
    for (const l of [packing, boiler, cold]) expect(l.bright).toBeLessThan(0.1)
  })
  it('lets water fly off the one that matters when time slows down, and not without moments', async () => {
    const r = await room(),
      moment = { kind: 'combo', at: at(0, 1.4, -6), dir: at(0, 0, -1), id: 4, safe: false } as const,
      data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data,
      born = () => {
        let n = 0
        for (let i = 0; i < data.count; i++) if (data.array[i * data.stride + 7]! > 0) n++
        return n
      }
    const more = (set: Partial<typeof r.settings>) => {
      Object.assign(r.settings, set)
      r.fx.reset()
      r.run(0.1)
      const was = born()
      r.bus.emit('moment', moment)
      const first = born() - was
      r.bus.emit('moment', moment)
      expect(born() - was, 'one moment in 12 s').toBe(first)
      return first
    }
    const all = more({ cinematic: true, gore: true }),
      clean = more({ cinematic: true, gore: false })
    expect(clean).toBeGreaterThan(30)
    expect(all, 'the blood comes with the hit').toBe(clean)
    expect(more({ cinematic: false, gore: true })).toBe(0)
  })
  it('tells every puff of mist how high the floor is, or the floor cuts it in a straight line', async () => {
    const r = await room()
    r.at.zone = 'slipway'
    r.run(12)
    const data = (r.grains.getAttribute('i0') as THREE.InterleavedBufferAttribute).data,
      floors: number[] = []
    for (let o = 0; o < data.array.length; o += data.stride)
      if (data.array[o + 7]! > 8) floors.push(data.array[o + 19]!) // nothing else lives that long
    expect(floors.length).toBeGreaterThan(3)
    expect(new Set(floors)).toEqual(new Set([0]))
  })
})
