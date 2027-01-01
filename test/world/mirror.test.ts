import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { alike, createMirror, looksDown, mirrored } from '../../src/world/mirror.ts'

function eye(at: [number, number, number], pitch: number, yaw: number, roll = 0) {
  const c = new THREE.PerspectiveCamera(74, 1.6, 0.03, 200)
  c.position.set(...at)
  c.rotation.set(pitch, yaw, roll, 'YXZ')
  c.updateMatrixWorld()
  c.updateProjectionMatrix()
  return c
}
const EYES = [
  eye([0, 1.65, 0], -0.3, 0),
  eye([-11, 1.1, -6], -0.1, 2.2),
  eye([12, 4.85, 2.5], -0.7, -0.4, 0.05),
  eye([3, 1.65, 9], 0.2, -2.9),
]

describe('the mirror in the floor', () => {
  it('shows a point above the floor where its mirror image is seen', () => {
    const out = new THREE.PerspectiveCamera(),
      place = new THREE.Matrix4()
    for (const c of EYES) {
      mirrored(c, out, place)
      expect(out.matrixWorld.determinant()).toBeCloseTo(1) // or every triangle would show its back
      for (const [ahead, side, high] of [
        [4, 0.5, 1.7],
        [9, -2, 0.3],
        [14, 5, 3.2],
      ] as const) {
        // A thing, and the spot of the floor in which the eye sees it.
        const p = c.localToWorld(new THREE.Vector3(side, 0, -ahead))
        p.y = high
        const e = c.position,
          spot = e.clone().lerp(new THREE.Vector3(p.x, -p.y, p.z), e.y / (e.y + p.y))
        expect(spot.y).toBeCloseTo(0)
        // The floor looks up its place in the picture. There the camera below has drawn the thing.
        const looked = spot.clone().applyMatrix4(place),
          drawn = p.clone().applyMatrix4(out.matrixWorldInverse).applyMatrix4(out.projectionMatrix)
        expect(looked.x).toBeCloseTo(drawn.x / 2 + 0.5, 4)
        expect(looked.y).toBeCloseTo(drawn.y / 2 + 0.5, 4)
      }
    }
  })

  it('cuts away what lies under the floor', () => {
    const out = new THREE.PerspectiveCamera(),
      place = new THREE.Matrix4(),
      p = new THREE.Vector4()
    for (const c of EYES) {
      mirrored(c, out, place)
      for (const ahead of [2, 6, 20])
        for (const y of [-2, -0.3, -0.02, 0.02, 0.3, 2]) {
          const q = c.localToWorld(new THREE.Vector3(0, 0, -ahead))
          p.set(q.x, y, q.z, 1).applyMatrix4(out.matrixWorldInverse).applyMatrix4(out.projectionMatrix)
          if (p.w > 0) expect(p.z > -p.w, `${y} m at ${ahead} m`).toBe(y > 0)
        }
    }
  })

  it('knows when no floor is in the picture', () => {
    expect(looksDown(eye([0, 1.65, 0], 0, 1))).toBe(true)
    expect(looksDown(eye([0, 1.65, 0], 0.5, 1))).toBe(true)
    expect(looksDown(eye([0, 1.65, 0], 0.8, 1))).toBe(false)
    expect(looksDown(eye([0, -1, 0], -0.5, 1))).toBe(false)
  })

  /** A scene, and a renderer that only writes down what it is asked to draw. */
  function stage(high = true, all = () => false) {
    const scene = new THREE.Scene(),
      c = eye([0, 1.65, 0], -0.2, 0),
      uniforms: Record<string, THREE.IUniform> = {}
    const add = (name: string, o: THREE.Object3D = new THREE.Group()) => {
      o.name = name
      scene.add(o)
      return o
    }
    const building = add('cannery'),
      gun = add('gun in hand'),
      flare = add('rounds in flight'),
      off = add('off'),
      drowned = add('drowned'),
      stations = add('stations')
    flare.add(new THREE.PointLight())
    off.visible = false
    const block = new THREE.Mesh(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(15003 * 3), 3)),
      ),
      small = new THREE.Mesh(new THREE.BoxGeometry())
    stations.add(block, small)
    const mirror = createMirror(
      scene,
      c,
      uniforms,
      () => high,
      building,
      new Set(['drowned', 'stations']),
      undefined,
      all,
    )
    const into = new THREE.WebGLRenderTarget(1440, 900),
      log: { target: unknown; seen: string[]; block: boolean; small: boolean; texture: unknown }[] = []
    let now: unknown = into,
      fail = false
    const r = {
      domElement: { width: 1440, height: 900 },
      shadowMap: { autoUpdate: true },
      autoClear: true,
      clear() {},
      getActiveCubeFace: () => 0,
      getActiveMipmapLevel: () => 0,
      setRenderTarget(t: unknown) {
        now = t
      },
      render(s: THREE.Scene, camera: THREE.Camera) {
        ;(s.onBeforeRender as unknown as (...a: unknown[]) => void)(r, s, camera, now)
        log.push({
          target: now,
          seen: s.children.filter(o => o.visible).map(o => o.name),
          block: block.visible,
          small: small.visible,
          texture: uniforms.wMirror!.value,
        })
        if (fail && now === mirror.target) throw new Error('lost')
      },
    }
    return {
      scene,
      c,
      uniforms,
      mirror,
      into,
      log,
      r,
      gun,
      block,
      off,
      drowned,
      breaks: () => {
        fail = true
      },
      target: () => now,
    }
  }

  it('draws the room once more, without the gun and without the heaviest piece, and puts all back', () => {
    const t = stage()
    t.r.render(t.scene, t.c)
    expect(t.log.length).toBe(2)
    expect(t.log[0]!.target).toBe(t.mirror.target)
    expect(t.log[0]!.seen).toEqual(['cannery', 'rounds in flight', 'drowned', 'stations']) // what holds a lamp stays
    expect([t.log[0]!.block, t.log[0]!.small]).toEqual([false, true])
    expect(t.log[0]!.texture).not.toBe(t.mirror.target.texture) // nobody looks into the picture while it is drawn
    expect(t.log[1]).toMatchObject({ target: t.into, block: true, texture: t.mirror.target.texture })
    expect(t.uniforms.wMirrorOn!.value).toBe(1)
    expect([t.gun.visible, t.block.visible, t.off.visible]).toEqual([true, true, false])
    expect([t.mirror.target.width, t.mirror.target.height]).toEqual([1440, 900])
    t.into.setSize(1920, 1080)
    t.r.render(t.scene, t.c)
    expect([t.mirror.target.width, t.mirror.target.height]).toEqual([1920, 1080])
    expect([t.r.shadowMap.autoUpdate, t.scene.matrixWorldAutoUpdate]).toEqual([true, true])
  })

  it('has the shadows drawn for the puddles after a cut, and leaves the renderer as it was', () => {
    const scene = new THREE.Scene(),
      c = eye([0, 1.65, 0], -0.2, 0),
      building = new THREE.Group(),
      told: string[] = [],
      drawn: boolean[] = []
    let cut = true
    scene.add(building)
    const mirror = createMirror(
      scene,
      c,
      {},
      () => true,
      building,
      new Set(),
      camera => {
        const was = cut
        told.push(camera === c ? 'eye' : 'puddles')
        if (camera === c) cut = false
        return was
      },
    )
    const into = new THREE.WebGLRenderTarget(1440, 900)
    let now: unknown = into
    const r = {
      domElement: { width: 1440, height: 900 },
      shadowMap: { autoUpdate: true, needsUpdate: false },
      autoClear: true,
      clear() {},
      getActiveCubeFace: () => 0,
      getActiveMipmapLevel: () => 0,
      setRenderTarget(t: unknown) {
        now = t
      },
      render(s: THREE.Scene, camera: THREE.Camera) {
        ;(s.onBeforeRender as unknown as (...a: unknown[]) => void)(r, s, camera, now)
        drawn.push(r.shadowMap.autoUpdate || r.shadowMap.needsUpdate)
      },
    }
    r.render(scene, c)
    expect(told).toEqual(['puddles', 'eye'])
    expect(drawn).toEqual([true, true])
    expect(r.shadowMap).toEqual({ autoUpdate: true, needsUpdate: false })
    r.render(scene, c)
    expect(drawn.slice(2)).toEqual([false, true])
    expect(r.shadowMap).toEqual({ autoUpdate: true, needsUpdate: false }) // and no more after that
    expect(mirror.draws).toBe(2)
  })

  it('draws nothing more on low quality, for another camera, or with the floor out of view', () => {
    const low = stage(false)
    low.r.render(low.scene, low.c)
    expect(low.log.length).toBe(1)
    expect(low.uniforms.wMirrorOn!.value).toBe(0)
    const other = stage()
    other.r.render(other.scene, new THREE.PerspectiveCamera())
    expect(other.log.length).toBe(1)
    const up = stage()
    up.r.render(up.scene, up.c)
    up.c.rotation.x = 1
    up.c.updateMatrixWorld()
    up.r.render(up.scene, up.c)
    expect(up.log.length).toBe(3)
    expect(up.uniforms.wMirrorOn!.value).toBe(0)
  })

  it('is of the same kind as the picture itself: samples, type and depth, also after a change', () => {
    const t = stage(),
      kind = (r: THREE.WebGLRenderTarget) => [
        r.samples,
        r.texture.type,
        r.texture.format,
        r.depthBuffer,
        r.stencilBuffer,
        r.depthTexture?.type,
        r.depthTexture?.format,
      ]
    let gone = 0
    t.mirror.target.addEventListener('dispose', () => gone++)
    for (const [samples, type, depth] of [
      [4, THREE.HalfFloatType, THREE.UnsignedIntType],
      [2, THREE.HalfFloatType, THREE.UnsignedIntType],
      [4, THREE.FloatType, THREE.FloatType],
    ] as const) {
      t.into.samples = samples
      t.into.texture.type = type
      t.into.depthTexture = new THREE.DepthTexture(4, 4, depth)
      t.r.render(t.scene, t.c)
      expect(kind(t.mirror.target)).toEqual(kind(t.into))
      expect(t.mirror.target.depthTexture).not.toBe(t.into.depthTexture)
    }
    // Only a change throws the old one away.
    const was = gone,
      depth = t.mirror.target.depthTexture
    t.r.render(t.scene, t.c)
    expect(gone).toBe(was)
    expect(t.mirror.target.depthTexture).toBe(depth)
    const plain = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 })
    alike(t.mirror.target, plain)
    expect(kind(t.mirror.target)).toEqual(kind(plain))
  })

  it('is in the picture that sends all there is, wherever the eye looks', () => {
    let all = true
    const t = stage(true, () => all)
    t.c.rotation.x = 1
    t.c.updateMatrixWorld()
    t.r.render(t.scene, t.c)
    expect(t.log.length).toBe(2)
    expect(t.log[0]!.target).toBe(t.mirror.target)
    all = false
    t.r.render(t.scene, t.c)
    expect(t.log.length).toBe(3)
    const low = stage(false, () => true)
    low.r.render(low.scene, low.c)
    expect(low.log.length).toBe(1)
  })

  it('leaves nothing hidden when the drawing fails', () => {
    const t = stage()
    t.breaks()
    expect(() => t.r.render(t.scene, t.c)).toThrow('lost')
    expect([t.gun.visible, t.block.visible, t.off.visible]).toEqual([true, true, false])
    expect(t.uniforms.wMirrorOn!.value).toBe(0)
    expect(t.uniforms.wMirror!.value).not.toBe(t.mirror.target.texture)
    expect(t.target()).toBe(t.into)
  })
})
