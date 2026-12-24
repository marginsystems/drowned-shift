import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { everything } from '../../src/core/everything.ts'

describe('everything in one picture', () => {
  it('shows what is hidden, leaves the lights alone, and puts all of it back', () => {
    const scene = new THREE.Scene(), closed = new THREE.Group(), gun = new THREE.Mesh(), crate = new THREE.Mesh(), on = new THREE.PointLight(), off = new THREE.PointLight(), inside = new THREE.PointLight()
    closed.visible = gun.visible = off.visible = false; crate.frustumCulled = false; on.castShadow = off.castShadow = true
    closed.add(gun, inside); scene.add(closed, crate, on, off)
    const state = () => [closed, gun, crate, on, off, inside].map(o => [o.visible, o.frustumCulled]), before = state()
    const back = everything(scene), seen = new Set<THREE.Object3D>(); scene.traverseVisible(o => { seen.add(o) })
    expect([closed, gun, crate].every(o => seen.has(o) && !o.frustumCulled)).toBe(true)
    // `inside` was on, but in a closed room. Now that the room shows, it must not add to the lights.
    expect([on, off, inside].map(o => seen.has(o))).toEqual([true, false, false])
    expect([on, off, inside].map(o => o.shadow.needsUpdate)).toEqual([true, false, false])
    back(); expect(state()).toEqual(before)
  })
})
