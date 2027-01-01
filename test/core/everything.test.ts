import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { everything } from '../../src/core/everything.ts'

describe('everything in one picture', () => {
  it('shows what is hidden, leaves the lights alone, and puts all of it back', () => {
    const scene = new THREE.Scene(),
      closed = new THREE.Group(),
      gun = new THREE.Mesh(),
      crate = new THREE.Mesh(),
      on = new THREE.PointLight(),
      off = new THREE.PointLight(),
      inside = new THREE.PointLight()
    closed.visible = gun.visible = off.visible = false
    crate.frustumCulled = false
    on.castShadow = off.castShadow = true
    closed.add(gun, inside)
    scene.add(closed, crate, on, off)
    const state = () => [closed, gun, crate, on, off, inside].map(o => [o.visible, o.frustumCulled]),
      before = state()
    const back = everything(scene),
      seen = new Set<THREE.Object3D>()
    scene.traverseVisible(o => {
      seen.add(o)
    })
    expect([closed, gun, crate].every(o => seen.has(o) && !o.frustumCulled)).toBe(true)
    // `inside` was on, but in a closed room. Now that the room shows, it must not add to the lights.
    expect([on, off, inside].map(o => seen.has(o))).toEqual([true, false, false])
    expect([on, off, inside].map(o => o.shadow.needsUpdate)).toEqual([true, false, false])
    back()
    expect(state()).toEqual(before)
  })
  it('asks for a shader for the shadow of every thing, and leaves what a thing does for its shadow by itself', () => {
    const scene = new THREE.Scene(),
      shutter = new THREE.Mesh(),
      batch = new THREE.BatchedMesh(1, 3),
      body = new THREE.Mesh(),
      glass = new THREE.Mesh(),
      lamp = new THREE.SpotLight(),
      all = [shutter, batch, body, glass]
    let done = 0
    const its = () => {
      done++
    }
    body.onBeforeShadow = its
    shutter.castShadow = batch.castShadow = body.castShadow = lamp.castShadow = true
    scene.add(...all, lamp)
    const dark = new THREE.MeshDepthMaterial(),
      shadow = (o: THREE.Object3D) => {
        const was = dark.version
        o.onBeforeShadow(
          null as never,
          scene,
          null as never,
          new THREE.PerspectiveCamera(),
          new THREE.BufferGeometry(),
          dark,
          null as never,
        )
        return dark.version - was
      }
    const batched = vi.spyOn(THREE.BatchedMesh.prototype, 'onBeforeRender').mockImplementation(() => {}),
      back = everything(scene)
    expect(all.map(shadow)).toEqual([1, 1, 1, 0])
    expect(done).toBe(1)
    expect(batched).toHaveBeenCalledTimes(1) // it finds out what of it is in sight
    back()
    expect(all.map(shadow)).toEqual([0, 0, 0, 0])
    expect(body.onBeforeShadow).toBe(its)
    expect(all.map(o => Object.hasOwn(o, 'onBeforeShadow'))).toEqual([false, false, true, false])
    batched.mockRestore()
  })
  it('shows one of what there is none of yet, or its first would be drawn in the middle of play', () => {
    const scene = new THREE.Scene(),
      bits = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 40),
      drops = new THREE.Mesh(new THREE.InstancedBufferGeometry()),
      line = new THREE.Mesh(new THREE.BufferGeometry()),
      some = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 7)
    bits.count = drops.geometry.instanceCount = 0
    line.geometry.setDrawRange(0, 0)
    scene.add(bits, drops, line, some)
    const state = () => [bits.count, drops.geometry.instanceCount, line.geometry.drawRange.count, some.count],
      back = everything(scene)
    expect(state()).toEqual([1, 1, 3, 7])
    back()
    expect(state()).toEqual([0, 0, 0, 7])
  })
})
